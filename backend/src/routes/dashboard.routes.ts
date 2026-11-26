import { Router } from 'express';
import { IncidentStatus, ServiceStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get('/summary', async (_req, res) => {
  const [services, incidents, recentChecks] = await Promise.all([
    prisma.service.findMany({
      select: { id: true, name: true, status: true, environment: true, tier: true, region: true },
    }),
    prisma.incident.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        service: { select: { id: true, name: true, slug: true } },
        assignee: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.monitorCheck.findMany({
      orderBy: { checkedAt: 'desc' },
      take: 150,
      select: { ok: true, latencyMs: true, checkedAt: true, serviceId: true },
    }),
  ]);

  const totalServices = services.length;
  const operationalServices = services.filter((s) => s.status === ServiceStatus.OPERATIONAL).length;
  const degradedServices = services.filter((s) => s.status !== ServiceStatus.OPERATIONAL).length;

  const openIncidents = incidents.filter((i) => i.status !== IncidentStatus.RESOLVED);
  const resolvedIncidents = incidents.filter((i) => i.status === IncidentStatus.RESOLVED && i.resolvedAt);

  const severityCounts = {
    SEV1: openIncidents.filter((i) => i.severity === 'SEV1').length,
    SEV2: openIncidents.filter((i) => i.severity === 'SEV2').length,
    SEV3: openIncidents.filter((i) => i.severity === 'SEV3').length,
    SEV4: openIncidents.filter((i) => i.severity === 'SEV4').length,
  };

  const mttrMinutes =
    resolvedIncidents.length > 0
      ? Math.round(
          resolvedIncidents.reduce((sum, inc) => {
            const diffMs = (inc.resolvedAt?.getTime() ?? inc.createdAt.getTime()) - inc.createdAt.getTime();
            return sum + diffMs / 60000;
          }, 0) / resolvedIncidents.length
        )
      : 0;

  const totalChecks = recentChecks.length;
  const passedChecks = recentChecks.filter((c) => c.ok).length;
  const overallUptimePercent = totalChecks > 0 ? Number(((passedChecks / totalChecks) * 100).toFixed(2)) : 100;
  const avgLatencyMs =
    totalChecks > 0 ? Math.round(recentChecks.reduce((sum, c) => sum + c.latencyMs, 0) / totalChecks) : 0;

  const sortedLatencies = [...recentChecks].map((c) => c.latencyMs).sort((a, b) => a - b);
  const p95LatencyMs =
    sortedLatencies.length > 0 ? sortedLatencies[Math.floor(sortedLatencies.length * 0.95)] ?? avgLatencyMs : 0;

  // Build 12 telemetry buckets for dashboard sparkline/chart
  const chronologicalChecks = [...recentChecks].reverse();
  const bucketSize = Math.max(1, Math.ceil(chronologicalChecks.length / 12));
  const telemetrySeries: Array<{ label: string; avgLatencyMs: number; uptimePercent: number; checks: number }> = [];

  for (let i = 0; i < chronologicalChecks.length; i += bucketSize) {
    const slice = chronologicalChecks.slice(i, i + bucketSize);
    if (slice.length === 0) continue;
    const okCount = slice.filter((c) => c.ok).length;
    const avgLat = Math.round(slice.reduce((s, c) => s + c.latencyMs, 0) / slice.length);
    const ts = slice[slice.length - 1].checkedAt;
    telemetrySeries.push({
      label: ts.toISOString().slice(11, 16),
      avgLatencyMs: avgLat,
      uptimePercent: Number(((okCount / slice.length) * 100).toFixed(1)),
      checks: slice.length,
    });
  }

  res.json({
    success: true,
    data: {
      kpis: {
        totalServices,
        operationalServices,
        degradedServices,
        openIncidentsCount: openIncidents.length,
        sev1Count: severityCounts.SEV1,
        overallUptimePercent,
        avgLatencyMs,
        p95LatencyMs,
        mttrMinutes,
      },
      severityCounts,
      telemetrySeries,
      activeIncidents: openIncidents.slice(0, 8),
      services,
    },
  });
});
