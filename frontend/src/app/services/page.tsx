'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Globe, Play, Plus, Search, Server, X } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ServiceStatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiRequest } from '@/lib/api';
import { Environment, PaginationMeta, ServiceItem, ServiceStatus, ServiceTier } from '@/lib/types';

function ServicesContent() {
  const { user } = useAuth();
  const { notify } = useToast();
  const canWrite = user?.role === 'ADMIN' || user?.role === 'ENGINEER';

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 9, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    environment: 'PRODUCTION' as Environment,
    tier: 'TIER_1' as ServiceTier,
    region: 'us-east-1',
    endpointUrl: 'https://api.stratapulse.internal/health',
    slaTarget: '99.95',
    isPublic: true,
  });

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '9' });
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (envFilter) params.set('environment', envFilter);

      const data = await apiRequest<{ items: ServiceItem[]; pagination: PaginationMeta }>(`/services?${params.toString()}`);
      setServices(data.items);
      setPagination(data.pagination);
    } catch (err) {
      notify('Load error', err instanceof Error ? err.message : 'Unable to load services', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, envFilter, notify]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiRequest<{ service: ServiceItem }>('/services', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          slaTarget: Number(form.slaTarget),
        }),
      });
      notify('Service registered', `${res.service.name} added to catalog`, 'success');
      setShowCreate(false);
      setForm({
        name: '',
        description: '',
        environment: 'PRODUCTION',
        tier: 'TIER_1',
        region: 'us-east-1',
        endpointUrl: 'https://api.stratapulse.internal/health',
        slaTarget: '99.95',
        isPublic: true,
      });
      await loadServices();
    } catch (err) {
      notify('Validation error', err instanceof ApiError ? err.message : 'Unable to register service', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleProbe = async (svc: ServiceItem) => {
    setProbingId(svc.id);
    try {
      const res = await apiRequest<{ check: { ok: boolean; latencyMs: number; statusCode: number | null } }>(
        `/services/${svc.id}/probe`,
        { method: 'POST' }
      );
      notify(
        `Probe: ${svc.name}`,
        `HTTP ${res.check.statusCode ?? 'ERR'} · ${res.check.latencyMs}ms`,
        res.check.ok ? 'success' : 'error'
      );
      await loadServices();
    } catch (err) {
      notify('Probe failed', err instanceof ApiError ? err.message : 'Probe error', 'error');
    } finally {
      setProbingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Service Catalog</h1>
          <p className="text-sm text-slate-400">
            Monitored microservices, synthetic health targets, and SLA commitments.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" />
            Register Service
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="mt-6 grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by service name, slug, or region..."
            className="w-full rounded-xl border border-border bg-canvas py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {(['OPERATIONAL', 'DEGRADED', 'PARTIAL_OUTAGE', 'MAJOR_OUTAGE', 'MAINTENANCE'] as ServiceStatus[]).map(
            (st) => (
              <option key={st} value={st}>
                {st.replace('_', ' ')}
              </option>
            )
          )}
        </select>
        <select
          aria-label="Filter by environment"
          value={envFilter}
          onChange={(e) => {
            setEnvFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
        >
          <option value="">All Environments</option>
          <option value="PRODUCTION">PRODUCTION</option>
          <option value="STAGING">STAGING</option>
          <option value="DEVELOPMENT">DEVELOPMENT</option>
        </select>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      ) : services.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-surface/50 p-12 text-center">
          <Server className="mx-auto h-8 w-8 text-slate-500" />
          <p className="mt-3 text-base font-semibold text-white">No services match your filters</p>
          <p className="mt-1 text-xs text-slate-400">Try clearing the search query or register a new service.</p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 transition hover:border-sky-500/40"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/services/${svc.id}`} className="text-base font-semibold text-white hover:text-sky-300">
                    {svc.name}
                  </Link>
                  <ServiceStatusBadge status={svc.status} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                  <span className="rounded bg-elevated px-1.5 py-0.5 text-slate-300">{svc.environment}</span>
                  <span>{svc.tier.replace('_', ' ')}</span>
                  <span className="inline-flex items-center gap-1">
                    <Globe className="h-3 w-3" />
                    {svc.region}
                  </span>
                </div>
                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">{svc.description}</p>
              </div>

              <div className="mt-5 border-t border-border/80 pt-3.5">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>
                    Uptime: <strong>{svc.uptimePercent ?? 100}%</strong>
                  </span>
                  <span className="font-mono text-slate-400">{svc.avgLatencyMs ?? 0}ms avg</span>
                  <span>
                    Open Incidents: <strong>{svc.openIncidentsCount ?? 0}</strong>
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <Link
                    href={`/services/${svc.id}`}
                    className="rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40"
                  >
                    Inspect Details
                  </Link>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={probingId === svc.id}
                      onClick={() => handleProbe(svc)}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
                    >
                      <Play className="h-3 w-3" />
                      {probingId === svc.id ? 'Probing...' : 'Probe'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} services)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-white disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-white disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Create Service Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Register Monitored Service</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Service Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Checkout Orchestrator"
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Health Check Endpoint URL</label>
                <input
                  type="url"
                  required
                  value={form.endpointUrl}
                  onChange={(e) => setForm({ ...form, endpointUrl: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Description</label>
                <textarea
                  required
                  minLength={4}
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Handles payment intents and distributed transaction locks..."
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">Environment</label>
                  <select
                    value={form.environment}
                    onChange={(e) => setForm({ ...form, environment: e.target.value as Environment })}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                  >
                    <option value="PRODUCTION">PRODUCTION</option>
                    <option value="STAGING">STAGING</option>
                    <option value="DEVELOPMENT">DEVELOPMENT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Tier</label>
                  <select
                    value={form.tier}
                    onChange={(e) => setForm({ ...form, tier: e.target.value as ServiceTier })}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                  >
                    <option value="TIER_1">TIER_1</option>
                    <option value="TIER_2">TIER_2</option>
                    <option value="TIER_3">TIER_3</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">AWS Region</label>
                  <input
                    type="text"
                    required
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">SLA Target (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="90"
                    max="100"
                    value={form.slaTarget}
                    onChange={(e) => setForm({ ...form, slaTarget: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={form.isPublic}
                  onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                  className="rounded border-border bg-canvas text-sky-500"
                />
                Show on public status page
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-medium text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                >
                  {creating ? 'Registering...' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ServicesPage() {
  return (
    <ProtectedRoute>
      <ServicesContent />
    </ProtectedRoute>
  );
}
