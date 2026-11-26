'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertOctagon,
  ArrowUpRight,
  Clock,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { LatencyChart } from '@/components/LatencyChart';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { IncidentStatusBadge, ServiceStatusBadge, SeverityBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiRequest } from '@/lib/api';
import { DashboardSummary, IncidentStatus } from '@/lib/types';

function DashboardContent() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [updatingIncidentId, setUpdatingIncidentId] = useState<string | null>(null);

  const canWrite = user?.role === 'ADMIN' || user?.role === 'ENGINEER';

  const loadDashboard = useCallback(async () => {
    try {
      const data = await apiRequest<DashboardSummary>('/dashboard/summary');
      setSummary(data);
    } catch (err) {
      notify('Dashboard error', err instanceof Error ? err.message : 'Failed to load telemetry', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleRunProbe = async (serviceId: string, serviceName: string) => {
    setProbingId(serviceId);
    try {
      const res = await apiRequest<{ check: { ok: boolean; latencyMs: number; statusCode: number | null }; triggeredIncidentId: string | null }>(
        `/services/${serviceId}/probe`,
        { method: 'POST' }
      );
      notify(
        `Probe completed: ${serviceName}`,
        `Status ${res.check.statusCode ?? 'ERR'} · ${res.check.latencyMs}ms${res.triggeredIncidentId ? ' · Alert rule triggered incident!' : ''}`,
        res.check.ok ? 'success' : 'error'
      );
      await loadDashboard();
    } catch (err) {
      notify('Probe failed', err instanceof ApiError ? err.message : 'Request failed', 'error');
    } finally {
      setProbingId(null);
    }
  };

  const handleQuickTransition = async (incidentId: string, status: IncidentStatus) => {
    setUpdatingIncidentId(incidentId);
    try {
      await apiRequest(`/incidents/${incidentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('Incident updated', `Transitioned to ${status}`, 'success');
      await loadDashboard();
    } catch (err) {
      notify('Update failed', err instanceof ApiError ? err.message : 'Could not update incident', 'error');
    } finally {
      setUpdatingIncidentId(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = summary?.kpis;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">SRE Command Center</h1>
          <p className="text-sm text-slate-400">
            Real-time service health, synthetic probe latency, and active incident response.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-sky-500/40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Telemetry
          </button>
          <Link
            href="/services"
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Manage Services
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Operational Services</span>
            <Server className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {kpis?.operationalServices ?? 0}{' '}
            <span className="text-base font-normal text-slate-400">/ {kpis?.totalServices ?? 0}</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {kpis?.degradedServices ?? 0} degraded or maintenance
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Open Incidents</span>
            <AlertOctagon className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{kpis?.openIncidentsCount ?? 0}</p>
          <p className="mt-1 text-xs text-rose-300">
            {kpis?.sev1Count ?? 0} critical SEV1 active
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Synthetic Uptime</span>
            <Activity className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{kpis?.overallUptimePercent ?? 100}%</p>
          <p className="mt-1 text-xs text-slate-400">
            Avg {kpis?.avgLatencyMs ?? 0} ms · P95 {kpis?.p95LatencyMs ?? 0} ms
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Mean Time to Resolve</span>
            <Clock className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{kpis?.mttrMinutes ?? 0}m</p>
          <p className="mt-1 text-xs text-slate-400">Across resolved platform incidents</p>
        </div>
      </div>

      {/* Telemetry Chart & Active Incidents */}
      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="rounded-2xl border border-border bg-surface p-6 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">Probe Latency & Availability Trend</h2>
              <p className="text-xs text-slate-400">Aggregated across active monitored services</p>
            </div>
          </div>
          <LatencyChart series={summary?.telemetrySeries ?? []} />
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Active Incidents
            </h2>
            <Link href="/incidents" className="text-xs font-medium text-sky-400 hover:text-sky-300">
              View all
            </Link>
          </div>

          {(summary?.activeIncidents ?? []).length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-border text-center">
              <p className="text-sm font-medium text-emerald-300">Zero open incidents</p>
              <p className="mt-1 text-xs text-slate-400">All services are operating within SLOs.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {summary!.activeIncidents.map((inc) => (
                <div key={inc.id} className="rounded-xl border border-border bg-canvas/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-400">{inc.code}</span>
                      <SeverityBadge severity={inc.severity} />
                    </div>
                    <IncidentStatusBadge status={inc.status} />
                  </div>
                  <Link
                    href={`/incidents/${inc.id}`}
                    className="mt-2 block text-sm font-medium text-white hover:text-sky-300"
                  >
                    {inc.title}
                  </Link>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{inc.service?.name}</span>
                    {canWrite && (
                      <div className="flex gap-1.5">
                        {inc.status !== 'IDENTIFIED' && (
                          <button
                            type="button"
                            disabled={updatingIncidentId === inc.id}
                            onClick={() => handleQuickTransition(inc.id, 'IDENTIFIED')}
                            className="rounded border border-border px-2 py-0.5 text-slate-300 hover:border-sky-400/50 hover:text-white"
                          >
                            Identify
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={updatingIncidentId === inc.id}
                          onClick={() => handleQuickTransition(inc.id, 'RESOLVED')}
                          className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300 hover:bg-emerald-500/20"
                        >
                          Resolve
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Service Health Quick Matrix */}
      <section className="mt-6 rounded-2xl border border-border bg-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Service Fleet Quick Probe</h2>
            <p className="text-xs text-slate-400">
              Trigger on-demand synthetic HTTP checks to verify endpoint latency and alert thresholds.
            </p>
          </div>
          {!canWrite && (
            <span className="rounded-lg border border-border bg-canvas px-2.5 py-1 text-xs text-slate-400">
              Read-only Viewer Mode
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(summary?.services ?? []).map((svc) => (
            <div
              key={svc.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-canvas/70 p-4"
            >
              <div className="min-w-0">
                <Link href={`/services/${svc.id}`} className="truncate text-sm font-semibold text-white hover:text-sky-300">
                  {svc.name}
                </Link>
                <div className="mt-1 flex items-center gap-2">
                  <ServiceStatusBadge status={svc.status} />
                  <span className="font-mono text-[11px] text-slate-400">{svc.region}</span>
                </div>
              </div>
              {canWrite && (
                <button
                  type="button"
                  disabled={probingId === svc.id}
                  onClick={() => handleRunProbe(svc.id, svc.name)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  {probingId === svc.id ? 'Probing...' : 'Run Probe'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <DashboardContent />
    </ProtectedRoute>
  );
}
