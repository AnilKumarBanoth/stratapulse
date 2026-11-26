import {
  Environment,
  IncidentSeverity,
  IncidentStatus,
  PrismaClient,
  Role,
  ServiceStatus,
  ServiceTier,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding StrataPulse PostgreSQL database...');

  const passwordHash = await bcrypt.hash('StrataPulse#2026', 12);

  const [admin, engineer, viewer] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@stratapulse.io' },
      update: {},
      create: {
        email: 'admin@stratapulse.io',
        name: 'Elena Vance',
        passwordHash,
        role: Role.ADMIN,
        jobTitle: 'VP of Platform Reliability',
      },
    }),
    prisma.user.upsert({
      where: { email: 'sre@stratapulse.io' },
      update: {},
      create: {
        email: 'sre@stratapulse.io',
        name: 'Marcus Chen',
        passwordHash,
        role: Role.ENGINEER,
        jobTitle: 'Staff Site Reliability Engineer',
      },
    }),
    prisma.user.upsert({
      where: { email: 'viewer@stratapulse.io' },
      update: {},
      create: {
        email: 'viewer@stratapulse.io',
        name: 'Priya Nair',
        passwordHash,
        role: Role.VIEWER,
        jobTitle: 'Engineering Stakeholder',
      },
    }),
  ]);

  const serviceSeeds = [
    {
      name: 'Edge API Gateway',
      slug: 'edge-api-gateway',
      description: 'Primary AWS ALB + Envoy ingress routing global TLS traffic and JWT edge verification.',
      status: ServiceStatus.OPERATIONAL,
      environment: Environment.PRODUCTION,
      tier: ServiceTier.TIER_1,
      region: 'us-east-1',
      endpointUrl: 'https://gateway.stratapulse.internal/health',
      slaTarget: 99.99,
      isPublic: true,
      ownerId: admin.id,
    },
    {
      name: 'Auth & Identity Core',
      slug: 'auth-identity-core',
      description: 'OAuth2/JWT token minting, RBAC policy evaluation, and session revocation cluster.',
      status: ServiceStatus.OPERATIONAL,
      environment: Environment.PRODUCTION,
      tier: ServiceTier.TIER_1,
      region: 'us-east-1',
      endpointUrl: 'https://auth.stratapulse.internal/health',
      slaTarget: 99.99,
      isPublic: true,
      ownerId: engineer.id,
    },
    {
      name: 'Billing Ledger Worker',
      slug: 'billing-ledger-worker',
      description: 'Asynchronous Stripe webhook consumer and usage metering pipeline backed by SQS & RDS.',
      status: ServiceStatus.DEGRADED,
      environment: Environment.PRODUCTION,
      tier: ServiceTier.TIER_1,
      region: 'us-west-2',
      endpointUrl: 'https://billing.stratapulse.internal/health',
      slaTarget: 99.95,
      isPublic: true,
      ownerId: engineer.id,
    },
    {
      name: 'Telemetry Ingest Pipeline',
      slug: 'telemetry-ingest-pipeline',
      description: 'High-throughput OpenTelemetry metrics & synthetic probe ingestion service.',
      status: ServiceStatus.OPERATIONAL,
      environment: Environment.PRODUCTION,
      tier: ServiceTier.TIER_2,
      region: 'eu-central-1',
      endpointUrl: 'https://telemetry.stratapulse.internal/health',
      slaTarget: 99.9,
      isPublic: true,
      ownerId: admin.id,
    },
    {
      name: 'Notification Dispatch Hub',
      slug: 'notification-dispatch-hub',
      description: 'Multi-channel incident paging engine supporting Slack, PagerDuty webhooks, and SES email.',
      status: ServiceStatus.OPERATIONAL,
      environment: Environment.PRODUCTION,
      tier: ServiceTier.TIER_2,
      region: 'us-east-1',
      endpointUrl: 'https://notify.stratapulse.internal/health',
      slaTarget: 99.9,
      isPublic: true,
      ownerId: engineer.id,
    },
    {
      name: 'Staging Sandbox API',
      slug: 'staging-sandbox-api',
      description: 'Pre-production canary cluster for automated integration and load verification.',
      status: ServiceStatus.MAINTENANCE,
      environment: Environment.STAGING,
      tier: ServiceTier.TIER_3,
      region: 'us-east-1',
      endpointUrl: 'https://staging.stratapulse.internal/health',
      slaTarget: 99.0,
      isPublic: false,
      ownerId: engineer.id,
    },
  ];

  const services = [];
  for (const svc of serviceSeeds) {
    const upserted = await prisma.service.upsert({
      where: { slug: svc.slug },
      update: {},
      create: svc,
    });
    services.push(upserted);
  }

  const existingChecks = await prisma.monitorCheck.count();
  if (existingChecks === 0) {
    const now = Date.now();
    const checkRows: Array<{
      serviceId: string;
      statusCode: number;
      latencyMs: number;
      ok: boolean;
      region: string;
      errorMessage: string | null;
      checkedAt: Date;
    }> = [];

    for (const svc of services) {
      for (let i = 15; i >= 0; i--) {
        const isDegradedSvc = svc.slug === 'billing-ledger-worker';
        const isFailure = isDegradedSvc && (i === 2 || i === 5);
        const latencyMs = isDegradedSvc
          ? isFailure
            ? 2350
            : 680 + ((i * 37) % 240)
          : 34 + ((i * 19 + svc.name.length * 7) % 58);

        checkRows.push({
          serviceId: svc.id,
          statusCode: isFailure ? 503 : 200,
          latencyMs,
          ok: !isFailure,
          region: svc.region,
          errorMessage: isFailure ? 'Connection pool saturation timeout on RDS replica' : null,
          checkedAt: new Date(now - i * 15 * 60 * 1000),
        });
      }
    }
    await prisma.monitorCheck.createMany({ data: checkRows });
  }

  const existingRules = await prisma.alertRule.count();
  if (existingRules === 0) {
    await prisma.alertRule.createMany({
      data: services.slice(0, 4).map((svc, idx) => ({
        serviceId: svc.id,
        name: `${svc.name} Latency & Availability Guard`,
        maxLatencyMs: idx === 2 ? 1200 : 800,
        failureThreshold: 2,
        severity: idx < 2 ? IncidentSeverity.SEV1 : IncidentSeverity.SEV2,
        enabled: true,
      })),
    });
  }

  const billingService = services.find((s) => s.slug === 'billing-ledger-worker')!;
  const gatewayService = services.find((s) => s.slug === 'edge-api-gateway')!;
  const telemetryService = services.find((s) => s.slug === 'telemetry-ingest-pipeline')!;

  const existingIncidents = await prisma.incident.count();
  if (existingIncidents === 0) {
    await prisma.incident.create({
      data: {
        code: 'INC-1001',
        title: 'Elevated p95 latency on Billing Ledger Worker queue consumers',
        description:
          'SQS consumer batch processing latency spiked above 850ms in us-west-2 due to PostgreSQL connection pool contention.',
        severity: IncidentSeverity.SEV2,
        status: IncidentStatus.INVESTIGATING,
        impactSummary: 'Invoice PDF generation delayed by 2-4 minutes for ~8% of webhook events.',
        serviceId: billingService.id,
        createdById: engineer.id,
        assigneeId: engineer.id,
        acknowledgedAt: new Date(Date.now() - 42 * 60 * 1000),
        updates: {
          create: [
            {
              authorId: engineer.id,
              status: IncidentStatus.OPEN,
              message: 'Automated alert triggered: billing-ledger-worker exceeded 800ms latency budget.',
              createdAt: new Date(Date.now() - 50 * 60 * 1000),
            },
            {
              authorId: admin.id,
              status: IncidentStatus.INVESTIGATING,
              message: 'Scaled ECS worker tasks from 4 to 8 and inspecting RDS PgBouncer pool wait queue.',
              createdAt: new Date(Date.now() - 35 * 60 * 1000),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        code: 'INC-1000',
        title: 'Transient TLS handshake timeouts in eu-central-1 ingest edge',
        description:
          'Brief spike in TLS connection resets observed during certificate rotation window.',
        severity: IncidentSeverity.SEV3,
        status: IncidentStatus.RESOLVED,
        rootCause: 'Stale intermediate certificate chain on two Envoy sidecar containers.',
        impactSummary: '0.4% metric batch retries over a 9-minute window; zero data loss.',
        serviceId: telemetryService.id,
        createdById: admin.id,
        assigneeId: admin.id,
        acknowledgedAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
        resolvedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        createdAt: new Date(Date.now() - 25.5 * 60 * 60 * 1000),
        updates: {
          create: [
            {
              authorId: admin.id,
              status: IncidentStatus.IDENTIFIED,
              message: 'Isolated stale Envoy SDS secret cache on eu-central-1b.',
              createdAt: new Date(Date.now() - 24.5 * 60 * 60 * 1000),
            },
            {
              authorId: admin.id,
              status: IncidentStatus.RESOLVED,
              message: 'Rolled sidecar task revision and confirmed 100% TLS handshake success.',
              createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        code: 'INC-0999',
        title: 'Scheduled Edge API Gateway WAF ruleset rollout',
        description: 'Zero-downtime deployment of OWASP Core Rule Set v4 updates.',
        severity: IncidentSeverity.SEV4,
        status: IncidentStatus.RESOLVED,
        rootCause: 'Planned maintenance release.',
        impactSummary: 'No customer impact.',
        serviceId: gatewayService.id,
        createdById: engineer.id,
        assigneeId: engineer.id,
        acknowledgedAt: new Date(Date.now() - 72 * 60 * 60 * 1000),
        resolvedAt: new Date(Date.now() - 71.5 * 60 * 60 * 1000),
        createdAt: new Date(Date.now() - 72 * 60 * 60 * 1000),
      },
    });
  }

  const existingAudit = await prisma.auditLog.count();
  if (existingAudit === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          actorId: admin.id,
          actorEmail: admin.email,
          action: 'SYSTEM_BOOTSTRAP',
          resourceType: 'Platform',
          resourceId: 'stratapulse-prod',
          metadata: { seededServices: services.length, environment: 'local' },
        },
        {
          actorId: engineer.id,
          actorEmail: engineer.email,
          action: 'INCIDENT_CREATE',
          resourceType: 'Incident',
          resourceId: 'INC-1001',
          metadata: { severity: 'SEV2', service: 'billing-ledger-worker' },
        },
      ],
    });
  }

  console.log(`Seeded ${services.length} services, 3 users, incidents, checks, alert rules, and audit logs.`);
}

main()
  .catch((err) => {
    console.error('Database seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
