import { Router } from 'express';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { recordAuditLog } from '../services/audit.service';

export const adminRouter = Router();

adminRouter.use(authenticate);

adminRouter.get('/users', async (req, res) => {
  const isAdmin = req.user!.role === Role.ADMIN;
  const users = await prisma.user.findMany({
    where: isAdmin ? undefined : { isActive: true },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      jobTitle: true,
      ...(isAdmin ? { isActive: true, lastLoginAt: true, createdAt: true } : {}),
    },
  });

  res.json({ success: true, data: { users } });
});

const updateRoleSchema = z.object({
  role: z.nativeEnum(Role).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.patch(
  '/users/:id/role',
  authorize(Role.ADMIN),
  validate({
    params: z.object({ id: z.string().uuid() }),
    body: updateRoleSchema,
  }),
  async (req, res) => {
    const id = String(req.params.id);
    const body = req.body as z.infer<typeof updateRoleSchema>;

    if (id === req.user!.id && (body.role !== undefined && body.role !== Role.ADMIN || body.isActive === false)) {
      throw new BadRequestError('Administrators cannot demote or deactivate their own active session');
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundError('User not found');
    }

    const updated = await prisma.user.update({
      where: { id },
      data: body,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        jobTitle: true,
        isActive: true,
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'USER_ROLE_UPDATE',
      resourceType: 'User',
      resourceId: id,
      metadata: body,
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { user: updated } });
  }
);

const auditQuerySchema = z.object({
  resourceType: z.string().trim().optional(),
  action: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

adminRouter.get(
  '/audit-logs',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ query: auditQuerySchema }),
  async (req, res) => {
    const { resourceType, action, page, limit } = req.query as unknown as z.infer<typeof auditQuerySchema>;

    const where = {
      ...(resourceType ? { resourceType } : {}),
      ...(action ? { action: { contains: action, mode: 'insensitive' as const } } : {}),
    };

    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  }
);
