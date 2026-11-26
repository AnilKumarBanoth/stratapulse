export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'StrataPulse Reliability & Incident Operations API',
    version: '1.0.0',
    description:
      'Cloud-native REST API for service catalog management, synthetic health probing, incident command, alert rules, and RBAC audit logging.',
  },
  servers: [{ url: 'http://localhost:4000', description: 'Local Development Server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness probe',
        security: [],
        responses: { '200': { description: 'API process is alive' } },
      },
    },
    '/health/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness probe (verifies PostgreSQL connectivity)',
        security: [],
        responses: {
          '200': { description: 'Database connected and ready' },
          '503': { description: 'Database unavailable' },
        },
      },
    },
    '/api/v1/status/public': {
      get: {
        tags: ['Public Status'],
        summary: 'Get public service status board and active public incidents',
        security: [],
        responses: { '200': { description: 'Public status payload' } },
      },
    },
    '/api/v1/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new engineer account',
        security: [],
        responses: { '201': { description: 'User created with JWT pair' }, '409': { description: 'Email exists' } },
      },
    },
    '/api/v1/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate with email and password',
        security: [],
        responses: { '200': { description: 'Authenticated user and JWT pair' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and obtain new access token',
        security: [],
        responses: { '200': { description: 'Token rotated' } },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke refresh token and clear session cookies',
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/api/v1/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        responses: { '200': { description: 'User profile' } },
      },
    },
    '/api/v1/dashboard/summary': {
      get: {
        tags: ['Dashboard'],
        summary: 'Get aggregated SRE KPIs, latency series, and active incidents',
        responses: { '200': { description: 'Dashboard summary' } },
      },
    },
    '/api/v1/services': {
      get: {
        tags: ['Services'],
        summary: 'List services with search, filters, and pagination',
        responses: { '200': { description: 'Paginated services list' } },
      },
      post: {
        tags: ['Services'],
        summary: 'Create a monitored service (ADMIN, ENGINEER)',
        responses: { '201': { description: 'Service created' } },
      },
    },
    '/api/v1/services/{id}': {
      get: {
        tags: ['Services'],
        summary: 'Get service details, monitor checks, alert rules, and incidents',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Service detail' }, '404': { description: 'Not found' } },
      },
      patch: {
        tags: ['Services'],
        summary: 'Update service metadata or status (ADMIN, ENGINEER)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Service updated' } },
      },
      delete: {
        tags: ['Services'],
        summary: 'Delete a service (ADMIN only)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Service deleted' } },
      },
    },
    '/api/v1/services/{id}/probe': {
      post: {
        tags: ['Services'],
        summary: 'Trigger an immediate synthetic health probe and evaluate alert rules',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '201': { description: 'Probe executed and recorded' } },
      },
    },
    '/api/v1/incidents': {
      get: {
        tags: ['Incidents'],
        summary: 'List incidents with search, severity/status filters, and pagination',
        responses: { '200': { description: 'Paginated incidents list' } },
      },
      post: {
        tags: ['Incidents'],
        summary: 'Declare a new incident (ADMIN, ENGINEER)',
        responses: { '201': { description: 'Incident created' } },
      },
    },
    '/api/v1/incidents/{id}': {
      get: {
        tags: ['Incidents'],
        summary: 'Get incident details and chronological timeline updates',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Incident detail' } },
      },
      patch: {
        tags: ['Incidents'],
        summary: 'Update incident status, assignee, or root cause (ADMIN, ENGINEER)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Incident updated' } },
      },
    },
    '/api/v1/incidents/{id}/updates': {
      post: {
        tags: ['Incidents'],
        summary: 'Post a timeline update on an incident (ADMIN, ENGINEER)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '201': { description: 'Timeline update added' } },
      },
    },
    '/api/v1/users': {
      get: {
        tags: ['Admin'],
        summary: 'List team members',
        responses: { '200': { description: 'User list' } },
      },
    },
    '/api/v1/users/{id}/role': {
      patch: {
        tags: ['Admin'],
        summary: 'Update user role or active state (ADMIN only)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'User updated' } },
      },
    },
    '/api/v1/audit-logs': {
      get: {
        tags: ['Admin'],
        summary: 'Query immutable operations audit log (ADMIN, ENGINEER)',
        responses: { '200': { description: 'Paginated audit logs' } },
      },
    },
  },
};
