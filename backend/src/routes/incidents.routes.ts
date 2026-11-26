import { Router } from 'express';
import { IncidentSeverity, IncidentStatus, Prisma, Role, ServiceStatus } from '@prisma/client';
import { z } from 'zod';
import { NotFoundError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { recordAuditLog } from '../services/audit.service';

export const incidentsRouter = Router();

const listQuerySchema = z.object({
  q: z.string().trim().optional(),
  status: z.nativeEnum(IncidentStatus).optional(),
  severity: z.nativeEnum(IncidentSeverity).optional(),
  serviceId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

const createIncidentSchema = z.object({
  title: z.string().trim().min(4).max(200),
  description: z.string().trim().min(6).max(4000),
  severity: z.nativeEnum(IncidentSeverity).default(IncidentSeverity.SEV2),
  serviceId: z.string().uuid(),
  assigneeId: z.string().uuid().nullable().optional(),
  impactSummary: z.string().trim().max(1000).optional(),
});

const updateIncidentSchema = z.object({
  title: z.string().trim().min(4).max(200).optional(),
  description: z.string().trim().min(6).max(4000).optional(),
  severity: z.nativeEnum(IncidentSeverity).optional(),
  status: z.nativeEnum(IncidentStatus).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  rootCause: z.string().trim().max(4000).nullable().optional(),
  impactSummary: z.string().trim().max(1000).nullable().optional(),
  updateMessage: z.string().trim().min(2).max(2000).optional(),
});

const addUpdateSchema = z.object({
  status: z.nativeEnum(IncidentStatus),
  message: z.string().trim().min(2).max(2000),
});

incidentsRouter.use(authenticate);

incidentsRouter.get('/', validate({ query: listQuerySchema }), async (req, res) => {
  const { q, status, severity, serviceId, page, limit } = req.query as unknown as z.infer<
    typeof listQuerySchema
  >;

  const where: Prisma.IncidentWhereInput = {
    ...(status ? { status } : {}),
    ...(severity ? { severity } : {}),
    ...(serviceId ? { serviceId } : {}),
    ...(q
      ? {
          OR: [
            { code: { contains: q, mode: 'insensitive' } },
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.incident.count({ where }),
    prisma.incident.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ createdAt: 'desc' }],
      include: {
        service: { select: { id: true, name: true, slug: true, status: true, environment: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        assignee: { select: { id: true, name: true, email: true } },
        _count: { select: { updates: true } },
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
});

incidentsRouter.get('/:id', validate({ params: idParamSchema }), async (req, res) => {
  const id = String(req.params.id);
  const incident = await prisma.incident.findUnique({
    where: { id },
    include: {
      service: { select: { id: true, name: true, slug: true, status: true, environment: true, region: true } },
      createdBy: { select: { id: true, name: true, email: true, jobTitle: true } },
      assignee: { select: { id: true, name: true, email: true, jobTitle: true } },
      updates: {
        orderBy: { createdAt: 'desc' },
        include: {
          author: { select: { id: true, name: true, email: true, role: true } },
        },
      },
    },
  });

  if (!incident) {
    throw new NotFoundError('Incident not found');
  }

  res.json({ success: true, data: { incident } });
});

incidentsRouter.post(
  '/',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ body: createIncidentSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof createIncidentSchema>;

    const service = await prisma.service.findUnique({ where: { id: body.serviceId } });
    if (!service) {
      throw new NotFoundError('Target service not found');
    }

    const count = await prisma.incident.count();
    const code = `INC-${1001 + count + Math.floor(Math.random() * 90)}`;

    const incident = await prisma.$transaction(async (tx) => {
      const created = await tx.incident.create({
        data: {
          code,
          title: body.title,
          description: body.description,
          severity: body.severity,
          status: IncidentStatus.OPEN,
          impactSummary: body.impactSummary ?? null,
          serviceId: body.serviceId,
          createdById: req.user!.id,
          assigneeId: body.assigneeId ?? req.user!.id,
          updates: {
            create: {
              authorId: req.user!.id,
              status: IncidentStatus.OPEN,
              message: `Incident opened (${body.severity}): ${body.description}`,
            },
          },
        },
        include: {
          service: { select: { id: true, name: true, slug: true } },
          assignee: { select: { id: true, name: true, email: true } },
        },
      });

      if (body.severity === IncidentSeverity.SEV1 && service.status === ServiceStatus.OPERATIONAL) {
        await tx.service.update({
          where: { id: service.id },
          data: { status: ServiceStatus.PARTIAL_OUTAGE },
        });
      } else if (body.severity === IncidentSeverity.SEV2 && service.status === ServiceStatus.OPERATIONAL) {
        await tx.service.update({
          where: { id: service.id },
          data: { status: ServiceStatus.DEGRADED },
        });
      }

      return created;
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'INCIDENT_CREATE',
      resourceType: 'Incident',
      resourceId: incident.id,
      metadata: { code: incident.code, severity: incident.severity, serviceId: incident.serviceId },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: { incident } });
  }
);

incidentsRouter.patch(
  '/:id',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ params: idParamSchema, body: updateIncidentSchema }),
  async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.incident.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError('Incident not found');
    }

    const body = req.body as z.infer<typeof updateIncidentSchema>;
    const nextStatus = body.status ?? existing.status;

    const now = new Date();
    const acknowledgedAt =
      !existing.acknowledgedAt && nextStatus !== IncidentStatus.OPEN ? now : existing.acknowledgedAt;
    const resolvedAt =
      nextStatus === IncidentStatus.RESOLVED
        ? existing.resolvedAt ?? now
        : body.status
          ? null
          : existing.resolvedAt;

    const incident = await prisma.$transaction(async (tx) => {
      const updated = await tx.incident.update({
        where: { id: existing.id },
        data: {
          title: body.title,
          description: body.description,
          severity: body.severity,
          status: nextStatus,
          assigneeId: body.assigneeId,
          rootCause: body.rootCause,
          impactSummary: body.impactSummary,
          acknowledgedAt,
          resolvedAt,
        },
        include: {
          service: { select: { id: true, name: true, slug: true } },
          assignee: { select: { id: true, name: true, email: true } },
        },
      });

      if (body.status || body.updateMessage) {
        await tx.incidentUpdate.create({
          data: {
            incidentId: existing.id,
            authorId: req.user!.id,
            status: nextStatus,
            message: body.updateMessage ?? `Status updated from ${existing.status} to ${nextStatus}.`,
          },
        });
      }

      if (nextStatus === IncidentStatus.RESOLVED) {
        const otherOpen = await tx.incident.count({
          where: {
            serviceId: existing.serviceId,
            id: { not: existing.id },
            status: { not: IncidentStatus.RESOLVED },
          },
        });
        if (otherOpen === 0) {
          await tx.service.update({
            where: { id: existing.serviceId },
            data: { status: ServiceStatus.OPERATIONAL },
          });
        }
      }

      return updated;
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'INCIDENT_UPDATE',
      resourceType: 'Incident',
      resourceId: incident.id,
      metadata: { status: incident.status, severity: incident.severity },
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { incident } });
  }
);

incidentsRouter.post(
  '/:id/updates',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ params: idParamSchema, body: addUpdateSchema }),
  async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.incident.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError('Incident not found');
    }

    const { status, message } = req.body as z.infer<typeof addUpdateSchema>;
    const now = new Date();

    const update = await prisma.$transaction(async (tx) => {
      const entry = await tx.incidentUpdate.create({
        data: {
          incidentId: existing.id,
          authorId: req.user!.id,
          status,
          message,
        },
        include: {
          author: { select: { id: true, name: true, email: true, role: true } },
        },
      });

      await tx.incident.update({
        where: { id: existing.id },
        data: {
          status,
          acknowledgedAt: !existing.acknowledgedAt && status !== IncidentStatus.OPEN ? now : existing.acknowledgedAt,
          resolvedAt: status === IncidentStatus.RESOLVED ? existing.resolvedAt ?? now : null,
        },
      });

      if (status === IncidentStatus.RESOLVED) {
        const otherOpen = await tx.incident.count({
          where: {
            serviceId: existing.serviceId,
            id: { not: existing.id },
            status: { not: IncidentStatus.RESOLVED },
          },
        });
        if (otherOpen === 0) {
          await tx.service.update({
            where: { id: existing.serviceId },
            data: { status: ServiceStatus.OPERATIONAL },
          });
        }
      }

      return entry;
    });

    res.status(201).json({ success: true, data: { update } });
  }
);
