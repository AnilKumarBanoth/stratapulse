import { Router } from 'express';
import {
  Environment,
  IncidentSeverity,
  IncidentStatus,
  Prisma,
  Role,
  ServiceStatus,
  ServiceTier,
} from '@prisma/client';
import { z } from 'zod';
import { NotFoundError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { recordAuditLog } from '../services/audit.service';
import { runSyntheticProbe, validateSafeProbeUrl } from '../services/probe.service';

export const servicesRouter = Router();

const listQuerySchema = z.object({
  q: z.string().trim().optional(),
  status: z.nativeEnum(ServiceStatus).optional(),
  environment: z.nativeEnum(Environment).optional(),
  tier: z.nativeEnum(ServiceTier).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

const createServiceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(140)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  description: z.string().trim().min(4).max(2000),
  status: z.nativeEnum(ServiceStatus).default(ServiceStatus.OPERATIONAL),
  environment: z.nativeEnum(Environment).default(Environment.PRODUCTION),
  tier: z.nativeEnum(ServiceTier).default(ServiceTier.TIER_1),
  region: z.string().trim().min(2).max(64).default('us-east-1'),
  endpointUrl: z.string().trim().url().max(500),
  slaTarget: z.coerce.number().min(90).max(100).default(99.95),
  isPublic: z.boolean().default(true),
  ownerId: z.string().uuid().nullable().optional(),
});

const updateServiceSchema = createServiceSchema.partial();

const createAlertRuleSchema = z.object({
  name: z.string().trim().min(2).max(140),
  maxLatencyMs: z.coerce.number().int().min(50).max(30000).default(1500),
  failureThreshold: z.coerce.number().int().min(1).max(10).default(2),
  severity: z.nativeEnum(IncidentSeverity).default(IncidentSeverity.SEV2),
  enabled: z.boolean().default(true),
});

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

servicesRouter.use(authenticate);

servicesRouter.get('/', validate({ query: listQuerySchema }), async (req, res) => {
  const { q, status, environment, tier, page, limit } = req.query as unknown as z.infer<typeof listQuerySchema>;

  const where: Prisma.ServiceWhereInput = {
    ...(status ? { status } : {}),
    ...(environment ? { environment } : {}),
    ...(tier ? { tier } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { slug: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { region: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.service.count({ where }),
    prisma.service.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ tier: 'asc' }, { name: 'asc' }],
      include: {
        owner: { select: { id: true, name: true, email: true } },
        monitorChecks: {
          orderBy: { checkedAt: 'desc' },
          take: 20,
          select: { ok: true, latencyMs: true, checkedAt: true },
        },
        _count: {
          select: {
            incidents: { where: { status: { not: IncidentStatus.RESOLVED } } },
            alertRules: true,
          },
        },
      },
    }),
  ]);

  const services = items.map((svc) => {
    const totalChecks = svc.monitorChecks.length;
    const okChecks = svc.monitorChecks.filter((c) => c.ok).length;
    const uptimePercent = totalChecks > 0 ? Number(((okChecks / totalChecks) * 100).toFixed(2)) : 100;
    const avgLatencyMs =
      totalChecks > 0 ? Math.round(svc.monitorChecks.reduce((acc, c) => acc + c.latencyMs, 0) / totalChecks) : 0;

    return {
      ...svc,
      uptimePercent,
      avgLatencyMs,
      openIncidentsCount: svc._count.incidents,
      alertRulesCount: svc._count.alertRules,
    };
  });

  res.json({
    success: true,
    data: {
      items: services,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

servicesRouter.get('/:id', validate({ params: idParamSchema }), async (req, res) => {
  const id = String(req.params.id);
  const service = await prisma.service.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true, jobTitle: true } },
      alertRules: { orderBy: { createdAt: 'desc' } },
      monitorChecks: { orderBy: { checkedAt: 'desc' }, take: 30 },
      incidents: {
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          assignee: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  if (!service) {
    throw new NotFoundError('Service not found');
  }

  res.json({ success: true, data: { service } });
});

servicesRouter.post(
  '/',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ body: createServiceSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof createServiceSchema>;
    validateSafeProbeUrl(body.endpointUrl);

    const baseSlug = body.slug ?? toSlug(body.name);
    const existingSlug = await prisma.service.findUnique({ where: { slug: baseSlug } });
    const slug = existingSlug ? `${baseSlug}-${Math.floor(100 + Math.random() * 900)}` : baseSlug;

    const service = await prisma.service.create({
      data: {
        name: body.name,
        slug,
        description: body.description,
        status: body.status,
        environment: body.environment,
        tier: body.tier,
        region: body.region,
        endpointUrl: body.endpointUrl,
        slaTarget: body.slaTarget,
        isPublic: body.isPublic,
        ownerId: body.ownerId ?? req.user!.id,
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'SERVICE_CREATE',
      resourceType: 'Service',
      resourceId: service.id,
      metadata: { name: service.name, slug: service.slug, environment: service.environment },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: { service } });
  }
);

servicesRouter.patch(
  '/:id',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ params: idParamSchema, body: updateServiceSchema }),
  async (req, res) => {
    const id = String(req.params.id);
    const body = req.body as z.infer<typeof updateServiceSchema>;
    if (body.endpointUrl) {
      validateSafeProbeUrl(body.endpointUrl);
    }

    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError('Service not found');
    }

    const service = await prisma.service.update({
      where: { id },
      data: body,
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'SERVICE_UPDATE',
      resourceType: 'Service',
      resourceId: service.id,
      metadata: { updatedFields: Object.keys(body) },
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { service } });
  }
);

servicesRouter.delete(
  '/:id',
  authorize(Role.ADMIN),
  validate({ params: idParamSchema }),
  async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError('Service not found');
    }

    await prisma.service.delete({ where: { id } });

    await recordAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'SERVICE_DELETE',
      resourceType: 'Service',
      resourceId: id,
      metadata: { name: existing.name },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Service deleted successfully' });
  }
);

servicesRouter.post(
  '/:id/probe',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ params: idParamSchema }),
  async (req, res) => {
    const id = String(req.params.id);
    const result = await runSyntheticProbe(id, req.user!.id);
    if (!result) {
      throw new NotFoundError('Service not found');
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'SERVICE_PROBE',
      resourceType: 'Service',
      resourceId: id,
      metadata: {
        ok: result.check.ok,
        latencyMs: result.check.latencyMs,
        triggeredIncidentId: result.triggeredIncidentId,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: result });
  }
);

servicesRouter.post(
  '/:id/alert-rules',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({ params: idParamSchema, body: createAlertRuleSchema }),
  async (req, res) => {
    const id = String(req.params.id);
    const service = await prisma.service.findUnique({ where: { id } });
    if (!service) {
      throw new NotFoundError('Service not found');
    }

    const body = req.body as z.infer<typeof createAlertRuleSchema>;
    const alertRule = await prisma.alertRule.create({
      data: {
        serviceId: service.id,
        ...body,
      },
    });

    res.status(201).json({ success: true, data: { alertRule } });
  }
);

servicesRouter.delete(
  '/:id/alert-rules/:ruleId',
  authorize(Role.ADMIN, Role.ENGINEER),
  validate({
    params: z.object({ id: z.string().uuid(), ruleId: z.string().uuid() }),
  }),
  async (req, res) => {
    const id = String(req.params.id);
    const ruleId = String(req.params.ruleId);
    const existing = await prisma.alertRule.findFirst({
      where: { id: ruleId, serviceId: id },
    });
    if (!existing) {
      throw new NotFoundError('Alert rule not found');
    }

    await prisma.alertRule.delete({ where: { id: existing.id } });
    res.json({ success: true, message: 'Alert rule deleted' });
  }
);
