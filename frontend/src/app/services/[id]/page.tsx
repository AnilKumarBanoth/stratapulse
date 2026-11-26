'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, BellPlus, Play, Trash2 } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { IncidentStatusBadge, ServiceStatusBadge, SeverityBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiRequest } from '@/lib/api';
import { IncidentSeverity, ServiceItem, ServiceStatus } from '@/lib/types';

function ServiceDetailContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { notify } = useToast();

  const canWrite = user?.role === 'ADMIN' || user?.role === 'ENGINEER';
  const isAdmin = user?.role === 'ADMIN';

  const [service, setService] = useState<ServiceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);

  const [ruleName, setRuleName] = useState('');
  const [maxLatencyMs, setMaxLatencyMs] = useState('1200');
  const [failureThreshold, setFailureThreshold] = useState('2');
  const [ruleSeverity, setRuleSeverity] = useState<IncidentSeverity>('SEV2');

  const loadService = useCallback(async () => {
    try {
      const data = await apiRequest<{ service: ServiceItem }>(`/services/${id}`);
      setService(data.service);
    } catch (err) {
      notify('Error', err instanceof Error ? err.message : 'Service not found', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, notify]);

  useEffect(() => {
    loadService();
  }, [loadService]);

  const handleProbe = async () => {
    setProbing(true);
    try {
      const res = await apiRequest<{ check: { ok: boolean; latencyMs: number; statusCode: number | null } }>(
        `/services/${id}/probe`,
        { method: 'POST' }
      );
      notify(
        'Synthetic probe recorded',
        `HTTP ${res.check.statusCode ?? 'ERR'} · ${res.check.latencyMs}ms`,
        res.check.ok ? 'success' : 'error'
      );
      await loadService();
    } catch (err) {
      notify('Probe failed', err instanceof ApiError ? err.message : 'Failed', 'error');
    } finally {
      setProbing(false);
    }
  };

  const handleStatusChange = async (status: ServiceStatus) => {
    try {
      await apiRequest(`/services/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('Status updated', `Service marked ${status}`, 'success');
      await loadService();
    } catch (err) {
      notify('Update failed', err instanceof ApiError ? err.message : 'Error', 'error');
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/services/${id}/alert-rules`, {
        method: 'POST',
        body: JSON.stringify({
          name: ruleName.trim(),
          maxLatencyMs: Number(maxLatencyMs),
          failureThreshold: Number(failureThreshold),
          severity: ruleSeverity,
        }),
      });
      notify('Alert rule created', ruleName, 'success');
      setRuleName('');
      await loadService();
    } catch (err) {
      notify('Failed', err instanceof ApiError ? err.message : 'Could not add alert rule', 'error');
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      await apiRequest(`/services/${id}/alert-rules/${ruleId}`, { method: 'DELETE' });
      notify('Alert rule deleted', undefined, 'info');
      await loadService();
    } catch (err) {
      notify('Delete failed', err instanceof ApiError ? err.message : 'Error', 'error');
    }
  };

  const handleDeleteService = async () => {
    try {
      await apiRequest(`/services/${id}`, { method: 'DELETE' });
      notify('Service deleted', undefined, 'info');
      router.push('/services');
    } catch (err) {
      notify('Delete failed', err instanceof ApiError ? err.message : 'Error', 'error');
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-slate-400">Loading service telemetry...</div>;
  }

  if (!service) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <p className="text-white">Service not found.</p>
        <Link href="/services" className="mt-2 inline-block text-sm text-sky-400">
          Back to services
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/services" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Service Catalog
      </Link>

      <div className="mt-4 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-white">{service.name}</h1>
            <ServiceStatusBadge status={service.status} />
          </div>
          <p className="mt-1 font-mono text-xs text-slate-400">
            {service.endpointUrl} · {service.environment} · {service.region} · SLA {service.slaTarget}%
          </p>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">{service.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <>
              <select
                aria-label="Service status"
                value={service.status}
                onChange={(e) => handleStatusChange(e.target.value as ServiceStatus)}
                className="rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-white"
              >
                {(['OPERATIONAL', 'DEGRADED', 'PARTIAL_OUTAGE', 'MAJOR_OUTAGE', 'MAINTENANCE'] as ServiceStatus[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  )
                )}
              </select>
              <button
                type="button"
                disabled={probing}
                onClick={handleProbe}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {probing ? 'Probing...' : 'Run Probe'}
              </button>
            </>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={handleDeleteService}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Recent Monitor Checks */}
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-white">Recent Health Probes</h2>
          <div className="mt-4 max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-slate-400">
                <tr>
                  <th className="pb-2">Time</th>
                  <th className="pb-2">Result</th>
                  <th className="pb-2">Code</th>
                  <th className="pb-2">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(service.monitorChecks ?? []).map((chk, idx) => (
                  <tr key={chk.id ?? idx}>
                    <td className="py-2 font-mono text-slate-400">
                      {new Date(chk.checkedAt).toLocaleTimeString()}
                    </td>
                    <td className="py-2">
                      <span className={chk.ok ? 'text-emerald-400' : 'text-rose-400'}>
                        {chk.ok ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                    <td className="py-2 font-mono text-slate-300">{chk.statusCode ?? 'ERR'}</td>
                    <td className="py-2 font-mono text-slate-300">{chk.latencyMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Alert Rules */}
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-white">Automated Alert Rules</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Rules automatically open an incident when probe latency or failures exceed thresholds.
          </p>

          <div className="mt-4 space-y-2.5">
            {(service.alertRules ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No alert rules configured.</p>
            ) : (
              service.alertRules!.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-canvas/70 px-3.5 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">{rule.name}</span>
                      <SeverityBadge severity={rule.severity} />
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      Max Latency: {rule.maxLatencyMs}ms · Failures: {rule.failureThreshold}
                    </p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(rule.id)}
                      aria-label="Delete rule"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {canWrite && (
            <form onSubmit={handleAddRule} className="mt-5 space-y-3 border-t border-border pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <BellPlus className="h-3.5 w-3.5" />
                Add Alert Threshold
              </p>
              <input
                type="text"
                required
                placeholder="High Latency Guard"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={50}
                  value={maxLatencyMs}
                  onChange={(e) => setMaxLatencyMs(e.target.value)}
                  placeholder="Max ms"
                  className="rounded-xl border border-border bg-canvas px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={failureThreshold}
                  onChange={(e) => setFailureThreshold(e.target.value)}
                  placeholder="Failures"
                  className="rounded-xl border border-border bg-canvas px-2.5 py-1.5 text-xs text-white"
                />
                <select
                  value={ruleSeverity}
                  onChange={(e) => setRuleSeverity(e.target.value as IncidentSeverity)}
                  className="rounded-xl border border-border bg-canvas px-2 py-1.5 text-xs text-white"
                >
                  <option value="SEV1">SEV1</option>
                  <option value="SEV2">SEV2</option>
                  <option value="SEV3">SEV3</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
              >
                Save Rule
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Linked Incidents */}
      <section className="mt-6 rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold text-white">Service Incident History</h2>
        {(service.incidents ?? []).length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">No recorded incidents for this service.</p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {service.incidents!.map((inc) => (
              <Link
                key={inc.id}
                href={`/incidents/${inc.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-canvas/70 px-4 py-3 hover:border-sky-500/40"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-slate-400">{inc.code}</span>
                  <SeverityBadge severity={inc.severity} />
                  <span className="text-sm font-medium text-white">{inc.title}</span>
                </div>
                <IncidentStatusBadge status={inc.status} />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function ServiceDetailPage() {
  return (
    <ProtectedRoute>
      <ServiceDetailContent />
    </ProtectedRoute>
  );
}
