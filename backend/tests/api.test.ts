import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { validateSafeProbeUrl } from '../src/services/probe.service';

const app = createApp();

describe('StrataPulse Backend API & Security Integration Suite', () => {
  let adminToken = '';
  let viewerToken = '';
  let createdServiceId = '';
  let createdIncidentId = '';
  const uniqueEmail = `test-sre-${Date.now()}@stratapulse.io`;

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (createdIncidentId) {
      await prisma.incident.deleteMany({ where: { id: createdIncidentId } });
    }
    if (createdServiceId) {
      await prisma.service.deleteMany({ where: { id: createdServiceId } });
    }
    await prisma.user.deleteMany({ where: { email: uniqueEmail } });
    await prisma.$disconnect();
  });

  it('GET /health and /health/ready return healthy status and DB connectivity', async () => {
    const live = await request(app).get('/health');
    expect(live.status).toBe(200);
    expect(live.body.status).toBe('ok');

    const ready = await request(app).get('/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe('ready');
    expect(ready.body.checks.database.ok).toBe(true);
  });

  it('GET /api/v1/status/public returns seeded public services without requiring auth', async () => {
    const res = await request(app).get('/api/v1/status/public');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.services)).toBe(true);
    expect(res.body.data.services.length).toBeGreaterThanOrEqual(5);
  });

  it('GET /api/openapi.json serves OpenAPI 3.0.3 documentation', async () => {
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/api/v1/services']).toBeDefined();
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const res = await request(app).get('/api/v1/services');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('registers a new engineer account, hashes password, and supports login/refresh/me', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Test SRE User',
      email: uniqueEmail,
      password: 'Password#1234',
      jobTitle: 'QA Reliability Engineer',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.data.user.email).toBe(uniqueEmail);
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    expect(reg.body.data.accessToken).toBeTruthy();
    expect(reg.body.data.refreshToken).toBeTruthy();

    const login = await request(app).post('/api/v1/auth/login').send({
      email: uniqueEmail,
      password: 'Password#1234',
    });
    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toBeTruthy();

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(uniqueEmail);

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.body.data.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();
  });

  it('enforces RBAC: VIEWER cannot create services or inspect audit logs', async () => {
    const [adminLogin, viewerLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@stratapulse.io',
        password: 'StrataPulse#2026',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'viewer@stratapulse.io',
        password: 'StrataPulse#2026',
      }),
    ]);

    expect(adminLogin.status).toBe(200);
    expect(viewerLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;
    viewerToken = viewerLogin.body.data.accessToken;

    const viewerCreate = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        name: 'Unauthorized Service',
        description: 'Should fail RBAC',
        endpointUrl: 'https://blocked.stratapulse.internal/health',
      });
    expect(viewerCreate.status).toBe(403);

    const viewerAudit = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerAudit.status).toBe(403);
  });

  it('validates SSRF protections on probe URLs', () => {
    expect(() => validateSafeProbeUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => validateSafeProbeUrl('ftp://example.com/file')).toThrow();
    expect(validateSafeProbeUrl('https://api.stratapulse.internal/health').hostname).toBe(
      'api.stratapulse.internal'
    );
  });

  it('creates a service, runs synthetic health probe, opens and resolves an incident', async () => {
    const createSvc = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Checkout Mesh Proxy',
        description: 'Automated test microservice endpoint',
        environment: 'PRODUCTION',
        tier: 'TIER_1',
        region: 'us-east-1',
        endpointUrl: 'https://checkout-test.stratapulse.internal/health',
        slaTarget: 99.95,
      });

    expect(createSvc.status).toBe(201);
    createdServiceId = createSvc.body.data.service.id;

    const probeRes = await request(app)
      .post(`/api/v1/services/${createdServiceId}/probe`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(probeRes.status).toBe(201);
    expect(probeRes.body.data.check.ok).toBe(true);

    const createInc = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Synthetic Checkout latency spike',
        description: 'Automated integration test incident lifecycle check',
        severity: 'SEV2',
        serviceId: createdServiceId,
      });
    expect(createInc.status).toBe(201);
    createdIncidentId = createInc.body.data.incident.id;

    const addUpdate = await request(app)
      .post(`/api/v1/incidents/${createdIncidentId}/updates`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        message: 'Verified connection pool recovery and closed incident.',
      });
    expect(addUpdate.status).toBe(201);
    expect(addUpdate.body.data.update.status).toBe('RESOLVED');

    const dashboard = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.kpis.totalServices).toBeGreaterThanOrEqual(6);
  });
});
