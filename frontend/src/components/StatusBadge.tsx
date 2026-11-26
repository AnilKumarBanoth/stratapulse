'use client';

import React from 'react';
import { IncidentSeverity, IncidentStatus, Role, ServiceStatus } from '@/lib/types';

const SERVICE_STATUS_MAP: Record<ServiceStatus, { label: string; classes: string; dot: string }> = {
  OPERATIONAL: {
    label: 'Operational',
    classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  DEGRADED: {
    label: 'Degraded',
    classes: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    dot: 'bg-amber-400',
  },
  PARTIAL_OUTAGE: {
    label: 'Partial Outage',
    classes: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
    dot: 'bg-orange-400',
  },
  MAJOR_OUTAGE: {
    label: 'Major Outage',
    classes: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    dot: 'bg-rose-400',
  },
  MAINTENANCE: {
    label: 'Maintenance',
    classes: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    dot: 'bg-sky-400',
  },
};

const SEVERITY_MAP: Record<IncidentSeverity, string> = {
  SEV1: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  SEV2: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  SEV3: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  SEV4: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
};

const INCIDENT_STATUS_MAP: Record<IncidentStatus, string> = {
  OPEN: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  INVESTIGATING: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  IDENTIFIED: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  MONITORING: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
  RESOLVED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
};

const ROLE_MAP: Record<Role, string> = {
  ADMIN: 'border-purple-500/40 bg-purple-500/15 text-purple-300',
  ENGINEER: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  VIEWER: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
};

export function ServiceStatusBadge({ status }: { status: ServiceStatus }) {
  const cfg = SERVICE_STATUS_MAP[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: IncidentSeverity }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${SEVERITY_MAP[severity]}`}>
      {severity}
    </span>
  );
}

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${INCIDENT_STATUS_MAP[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${ROLE_MAP[role]}`}>
      {role}
    </span>
  );
}
