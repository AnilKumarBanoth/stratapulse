import { Router } from 'express';
import { IncidentStatus } from '@prisma/client';
import { checkDatabaseHealth, prisma } from '../lib/prisma';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'stratapulse-api',
    version: '1.0.0',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/health/ready', async (_req, res) => {
  const db = await checkDatabaseHealth();
  if (!db.ok) {
    res.status(503).json({
      status: 'degraded',
      checks: { database: db },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  res.json({
    status: 'ready',
    checks: { database: db },
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/api/v1/status/public', async (_req, res) => {
  const [services, activeIncidents] = await Promise.all([
    prisma.service.findMany({
      where: { isPublic: true },
      orderBy: [{ tier: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        status: true,
        environment: true,
        tier: true,
        region: true,
        slaTarget: true,
        updatedAt: true,
        monitorChecks: {
          orderBy: { checkedAt: 'desc' },
          take: 24,
          select: {
            ok: true,
            latencyMs: true,
            checkedAt: true,
          },
        },
      },
    }),
    prisma.incident.findMany({
      where: {
        status: { not: IncidentStatus.RESOLVED },
        service: { isPublic: true },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        code: true,
        title: true,
        severity: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        service: {
          select: { id: true, name: true, slug: true },
        },
        updates: {
          orderBy: { createdAt: 'desc' },
          take: 3,
          select: {
            id: true,
            status: true,
            message: true,
            createdAt: true,
          },
        },
      },
    }),
  ]);

  const enrichedServices = services.map((svc) => {
    const total = svc.monitorChecks.length;
    const passed = svc.monitorChecks.filter((c) => c.ok).length;
    const uptimePercent = total > 0 ? Number(((passed / total) * 100).toFixed(2)) : 100;
    const avgLatencyMs =
      total > 0 ? Math.round(svc.monitorChecks.reduce((sum, c) => sum + c.latencyMs, 0) / total) : 0;

    return {
      id: svc.id,
      name: svc.name,
      slug: svc.slug,
      description: svc.description,
      status: svc.status,
      environment: svc.environment,
      tier: svc.tier,
      region: svc.region,
      slaTarget: svc.slaTarget,
      uptimePercent,
      avgLatencyMs,
      recentChecks: svc.monitorChecks.slice(0, 16).reverse(),
      updatedAt: svc.updatedAt,
    };
  });

  const hasOutage = enrichedServices.some(
    (s) => s.status === 'MAJOR_OUTAGE' || s.status === 'PARTIAL_OUTAGE'
  );
  const hasDegraded = enrichedServices.some((s) => s.status === 'DEGRADED');

  res.json({
    success: true,
    data: {
      overallStatus: hasOutage ? 'OUTAGE' : hasDegraded ? 'DEGRADED' : 'OPERATIONAL',
      services: enrichedServices,
      activeIncidents,
      generatedAt: new Date().toISOString(),
    },
  });
});
