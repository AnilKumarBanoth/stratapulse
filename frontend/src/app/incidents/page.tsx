'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertOctagon, ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { IncidentStatusBadge, SeverityBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiRequest } from '@/lib/api';
import { IncidentItem, IncidentSeverity, IncidentStatus, PaginationMeta, ServiceItem, User } from '@/lib/types';

function IncidentsContent() {
  const { user } = useAuth();
  const { notify } = useToast();
  const canWrite = user?.role === 'ADMIN' || user?.role === 'ENGINEER';

  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    severity: 'SEV2' as IncidentSeverity,
    serviceId: '',
    assigneeId: '',
    impactSummary: '',
  });

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (severityFilter) params.set('severity', severityFilter);

      const data = await apiRequest<{ items: IncidentItem[]; pagination: PaginationMeta }>(
        `/incidents?${params.toString()}`
      );
      setIncidents(data.items);
      setPagination(data.pagination);
    } catch (err) {
      notify('Error', err instanceof Error ? err.message : 'Unable to load incidents', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, severityFilter, notify]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    if (!canWrite) return;
    Promise.all([
      apiRequest<{ items: ServiceItem[] }>('/services?limit=50'),
      apiRequest<{ users: User[] }>('/users'),
    ])
      .then(([svcRes, usrRes]) => {
        setServices(svcRes.items);
        setUsers(usrRes.users);
        if (svcRes.items[0]) {
          setForm((prev) => ({ ...prev, serviceId: prev.serviceId || svcRes.items[0].id }));
        }
      })
      .catch(() => {});
  }, [canWrite]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiRequest<{ incident: IncidentItem }>('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim(),
          severity: form.severity,
          serviceId: form.serviceId,
          assigneeId: form.assigneeId || null,
          impactSummary: form.impactSummary.trim() || undefined,
        }),
      });
      notify('Incident declared', `${res.incident.code} opened`, 'success');
      setShowCreate(false);
      setForm((prev) => ({ ...prev, title: '', description: '', impactSummary: '' }));
      await loadIncidents();
    } catch (err) {
      notify('Failed', err instanceof ApiError ? err.message : 'Could not create incident', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Incident Command</h1>
          <p className="text-sm text-slate-400">
            Track active outages, assign on-call responders, and publish resolution timelines.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-500/20 hover:bg-rose-400"
          >
            <Plus className="h-4 w-4" />
            Declare Incident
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
            placeholder="Search by code (INC-1001), title, or description..."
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
          className="rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
        >
          <option value="">All Statuses</option>
          {(['OPEN', 'INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED'] as IncidentStatus[]).map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
        >
          <option value="">All Severities</option>
          {(['SEV1', 'SEV2', 'SEV3', 'SEV4'] as IncidentSeverity[]).map((sv) => (
            <option key={sv} value={sv}>
              {sv}
            </option>
          ))}
        </select>
      </div>

      {/* List */}
      {loading ? (
        <div className="mt-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-surface/50 p-12 text-center">
          <AlertOctagon className="mx-auto h-8 w-8 text-slate-500" />
          <p className="mt-3 text-base font-semibold text-white">No incidents found</p>
          <p className="mt-1 text-xs text-slate-400">Adjust filters or declare a new incident.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {incidents.map((inc) => (
            <Link
              key={inc.id}
              href={`/incidents/${inc.id}`}
              className="block rounded-2xl border border-border bg-surface p-5 transition hover:border-sky-500/40"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-sky-300">{inc.code}</span>
                  <SeverityBadge severity={inc.severity} />
                  <IncidentStatusBadge status={inc.status} />
                  <span className="text-xs text-slate-400">· {inc.service?.name}</span>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  {new Date(inc.createdAt).toLocaleString()}
                </span>
              </div>
              <h2 className="mt-2 text-base font-semibold text-white">{inc.title}</h2>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{inc.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                <span>Assignee: {inc.assignee?.name ?? 'Unassigned'}</span>
                <span>Updates: {inc._count?.updates ?? 0}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} incidents)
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

      {/* Create Incident Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Declare New Incident</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Incident Title</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Elevated 502 error rate on Edge API Gateway"
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">Impacted Service</label>
                  <select
                    required
                    value={form.serviceId}
                    onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Severity</label>
                  <select
                    value={form.severity}
                    onChange={(e) => setForm({ ...form, severity: e.target.value as IncidentSeverity })}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                  >
                    <option value="SEV1">SEV1 (Critical Outage)</option>
                    <option value="SEV2">SEV2 (Major Degradation)</option>
                    <option value="SEV3">SEV3 (Minor Impact)</option>
                    <option value="SEV4">SEV4 (Advisory)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Assign On-Call Responder</label>
                <select
                  value={form.assigneeId}
                  onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                >
                  <option value="">Auto-assign to me</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Incident Description</label>
                <textarea
                  required
                  minLength={6}
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe symptoms, affected regions, and initial observations..."
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Customer Impact Summary (optional)</label>
                <input
                  type="text"
                  value={form.impactSummary}
                  onChange={(e) => setForm({ ...form, impactSummary: e.target.value })}
                  placeholder="Approx. 2% of EU API requests receiving 502 responses"
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-white"
                />
              </div>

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
                  className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60"
                >
                  {creating ? 'Declaring...' : 'Declare Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function IncidentsPage() {
  return (
    <ProtectedRoute>
      <IncidentsContent />
    </ProtectedRoute>
  );
}
