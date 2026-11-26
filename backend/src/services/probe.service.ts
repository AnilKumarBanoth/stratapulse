import { IncidentSeverity, IncidentStatus, ServiceStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { BadRequestError } from '../lib/errors';

const BLOCKED_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal', '0.0.0.0']);

export function validateSafeProbeUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestError('Invalid endpoint URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestError('Endpoint URL must use http or https protocol');
  }

  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host) || host.startsWith('169.254.')) {
    throw new BadRequestError('Endpoint URL points to a restricted metadata host');
  }

  return parsed;
}

export async function runSyntheticProbe(serviceId: string, actorId?: string) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    include: {
      alertRules: { where: { enabled: true } },
    },
  });

  if (!service) {
    return null;
  }

  const parsedUrl = validateSafeProbeUrl(service.endpointUrl);
  const hostname = parsedUrl.hostname.toLowerCase();
  const isInternalDemo =
    hostname.endsWith('.stratapulse.internal') || hostname.endsWith('.example.com') || hostname.endsWith('.local');

  let ok = true;
  let statusCode: number | null = 200;
  let latencyMs = 45;
  let errorMessage: string | null = null;

  if (isInternalDemo) {
    // Deterministic simulated probe for built-in internal demo services
    const baseLatency =
      service.status === ServiceStatus.DEGRADED
        ? 920
        : service.status === ServiceStatus.MAJOR_OUTAGE || service.status === ServiceStatus.PARTIAL_OUTAGE
          ? 2400
          : 48;
    latencyMs = baseLatency + Math.floor(Math.random() * 65);
    if (service.status === ServiceStatus.MAJOR_OUTAGE) {
      ok = false;
      statusCode = 503;
      errorMessage = 'Upstream health endpoint returned 503 Service Unavailable';
    } else if (service.status === ServiceStatus.PARTIAL_OUTAGE) {
      ok = false;
      statusCode = 502;
      errorMessage = 'Bad Gateway from edge upstream target';
    } else if (service.status === ServiceStatus.MAINTENANCE) {
      ok = true;
      statusCode = 200;
    }
  } else {
    const start = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), env.PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(parsedUrl.toString(), {
        method: 'GET',
        signal: controller.signal,
        headers: { 'User-Agent': 'StrataPulse-SyntheticProbe/1.0' },
      });
      latencyMs = Math.max(1, Date.now() - start);
      statusCode = response.status;
      ok = response.ok;
      if (!response.ok) {
        errorMessage = `HTTP ${response.status} ${response.statusText}`.trim();
      }
    } catch (err) {
      latencyMs = Math.max(1, Date.now() - start);
      ok = false;
      statusCode = null;
      errorMessage = err instanceof Error ? err.message : 'Probe connection failed';
    } finally {
      clearTimeout(timeout);
    }
  }

  const check = await prisma.monitorCheck.create({
    data: {
      serviceId: service.id,
      statusCode,
      latencyMs,
      ok,
      region: service.region,
      errorMessage,
    },
  });

  let triggeredIncidentId: string | null = null;

  if (service.alertRules.length > 0 && actorId) {
    const recentChecks = await prisma.monitorCheck.findMany({
      where: { serviceId: service.id },
      orderBy: { checkedAt: 'desc' },
      take: 5,
    });

    for (const rule of service.alertRules) {
      const consecutiveFailures = recentChecks.slice(0, rule.failureThreshold).filter((c) => !c.ok).length;
      const breachedFailure = recentChecks.length >= rule.failureThreshold && consecutiveFailures >= rule.failureThreshold;
      const breachedLatency = ok && latencyMs > rule.maxLatencyMs;

      if (breachedFailure || breachedLatency) {
        const existingOpen = await prisma.incident.findFirst({
          where: {
            serviceId: service.id,
            status: { not: IncidentStatus.RESOLVED },
          },
        });

        if (!existingOpen) {
          const code = `INC-${Math.floor(1000 + Math.random() * 9000)}`;
          const reason = breachedFailure
            ? `Alert rule "${rule.name}" triggered: ${consecutiveFailures} consecutive failed health probes.`
            : `Alert rule "${rule.name}" triggered: probe latency ${latencyMs}ms exceeded ${rule.maxLatencyMs}ms threshold.`;

          const incident = await prisma.incident.create({
            data: {
              code,
              title: `${service.name}: ${breachedFailure ? 'Health probe failures detected' : 'High latency threshold breached'}`,
              description: reason,
              severity: rule.severity,
              status: IncidentStatus.OPEN,
              serviceId: service.id,
              createdById: actorId,
              updates: {
                create: {
                  authorId: actorId,
                  status: IncidentStatus.OPEN,
                  message: reason,
                },
              },
            },
          });
          triggeredIncidentId = incident.id;

          await prisma.service.update({
            where: { id: service.id },
            data: {
              status:
                rule.severity === IncidentSeverity.SEV1 ? ServiceStatus.MAJOR_OUTAGE : ServiceStatus.DEGRADED,
            },
          });
        }
        break;
      }
    }
  }

  return { check, triggeredIncidentId };
}
