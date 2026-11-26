export type Role = 'ADMIN' | 'ENGINEER' | 'VIEWER';

export type ServiceStatus =
  | 'OPERATIONAL'
  | 'DEGRADED'
  | 'PARTIAL_OUTAGE'
  | 'MAJOR_OUTAGE'
  | 'MAINTENANCE';

export type Environment = 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT';
export type ServiceTier = 'TIER_1' | 'TIER_2' | 'TIER_3';
export type IncidentSeverity = 'SEV1' | 'SEV2' | 'SEV3' | 'SEV4';
export type IncidentStatus = 'OPEN' | 'INVESTIGATING' | 'IDENTIFIED' | 'MONITORING' | 'RESOLVED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  jobTitle?: string | null;
  isActive?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface MonitorCheck {
  id?: string;
  statusCode?: number | null;
  latencyMs: number;
  ok: boolean;
  region?: string;
  errorMessage?: string | null;
  checkedAt: string;
}

export interface AlertRule {
  id: string;
  serviceId: string;
  name: string;
  maxLatencyMs: number;
  failureThreshold: number;
  severity: IncidentSeverity;
  enabled: boolean;
  createdAt: string;
}

export interface ServiceItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  status: ServiceStatus;
  environment: Environment;
  tier: ServiceTier;
  region: string;
  endpointUrl: string;
  slaTarget: number;
  isPublic: boolean;
  owner?: { id: string; name: string; email: string; jobTitle?: string | null } | null;
  uptimePercent?: number;
  avgLatencyMs?: number;
  openIncidentsCount?: number;
  alertRulesCount?: number;
  monitorChecks?: MonitorCheck[];
  recentChecks?: MonitorCheck[];
  alertRules?: AlertRule[];
  incidents?: IncidentItem[];
  updatedAt: string;
  createdAt?: string;
}

export interface IncidentUpdateItem {
  id: string;
  incidentId: string;
  status: IncidentStatus;
  message: string;
  createdAt: string;
  author: { id: string; name: string; email: string; role: Role };
}

export interface IncidentItem {
  id: string;
  code: string;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  rootCause?: string | null;
  impactSummary?: string | null;
  serviceId: string;
  service?: { id: string; name: string; slug: string; status?: ServiceStatus; environment?: Environment; region?: string };
  createdBy?: { id: string; name: string; email: string; jobTitle?: string | null };
  assignee?: { id: string; name: string; email: string; jobTitle?: string | null } | null;
  assigneeId?: string | null;
  acknowledgedAt?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  updates?: IncidentUpdateItem[];
  _count?: { updates: number };
}

export interface DashboardSummary {
  kpis: {
    totalServices: number;
    operationalServices: number;
    degradedServices: number;
    openIncidentsCount: number;
    sev1Count: number;
    overallUptimePercent: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    mttrMinutes: number;
  };
  severityCounts: Record<IncidentSeverity, number>;
  telemetrySeries: Array<{
    label: string;
    avgLatencyMs: number;
    uptimePercent: number;
    checks: number;
  }>;
  activeIncidents: IncidentItem[];
  services: Array<{
    id: string;
    name: string;
    status: ServiceStatus;
    environment: Environment;
    tier: ServiceTier;
    region: string;
  }>;
}

export interface AuditLogItem {
  id: string;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
  actor?: { id: string; name: string; email: string; role: Role } | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
