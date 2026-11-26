'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, MessageSquarePlus, Save } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { IncidentStatusBadge, SeverityBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiRequest } from '@/lib/api';
import { IncidentItem, IncidentStatus, User } from '@/lib/types';

function IncidentDetailContent() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { notify } = useToast();
  const canWrite = user?.role === 'ADMIN' || user?.role === 'ENGINEER';

  const [incident, setIncident] = useState<IncidentItem | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [nextStatus, setNextStatus] = useState<IncidentStatus>('INVESTIGATING');
  const [message, setMessage] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadIncident = useCallback(async () => {
    try {
      const data = await apiRequest<{ incident: IncidentItem }>(`/incidents/${id}`);
      setIncident(data.incident);
      setNextStatus(data.incident.status);
      setRootCause(data.incident.rootCause ?? '');
      setAssigneeId(data.incident.assigneeId ?? '');
    } catch (err) {
      notify('Error', err instanceof Error ? err.message : 'Incident not found', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, notify]);

  useEffect(() => {
    loadIncident();
    apiRequest<{ users: User[] }>('/users')
      .then((res) => setUsers(res.users))
      .catch(() => {});
  }, [loadIncident]);

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(`/incidents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          assigneeId: assigneeId || null,
          rootCause: rootCause.trim() || null,
        }),
      });
      notify('Incident saved', 'Assignee and root cause notes updated', 'success');
      await loadIncident();
    } catch (err) {
      notify('Save failed', err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSaving(true);
    try {
      await apiRequest(`/incidents/${id}/updates`, {
        method: 'POST',
        body: JSON.stringify({
          status: nextStatus,
          message: message.trim(),
        }),
      });
      notify('Timeline updated', `Status: ${nextStatus}`, 'success');
      setMessage('');
      await loadIncident();
    } catch (err) {
      notify('Update failed', err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-slate-400">Loading incident room...</div>;
  }

  if (!incident) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <p className="text-white">Incident not found.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/incidents" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Incidents
      </Link>

      <div className="mt-4 rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-sm font-semibold text-sky-300">{incident.code}</span>
          <SeverityBadge severity={incident.severity} />
          <IncidentStatusBadge status={incident.status} />
          {incident.service && (
            <Link href={`/services/${incident.service.id}`} className="text-xs text-slate-300 hover:text-sky-300">
              · Service: {incident.service.name}
            </Link>
          )}
        </div>
        <h1 className="mt-3 text-2xl font-bold text-white">{incident.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{incident.description}</p>
        {incident.impactSummary && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <strong>Customer Impact:</strong> {incident.impactSummary}
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Timeline */}
        <div className="space-y-6 lg:col-span-2">
          {canWrite && (
            <form onSubmit={handlePostUpdate} className="rounded-2xl border border-border bg-surface p-6">
              <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                <MessageSquarePlus className="h-4 w-4 text-sky-400" />
                Post Responder Update
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <select
                  aria-label="New status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as IncidentStatus)}
                  className="rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-white"
                >
                  {(['OPEN', 'INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED'] as IncidentStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    )
                  )}
                </select>
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Mitigation deployed, verifying recovery metrics..."
                    className="w-full rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="mt-3 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                Publish Update
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="text-base font-semibold text-white">Incident Timeline</h2>
            <div className="mt-4 space-y-4">
              {(incident.updates ?? []).length === 0 ? (
                <p className="text-xs text-slate-400">No timeline entries yet.</p>
              ) : (
                incident.updates!.map((upd) => (
                  <div key={upd.id} className="border-l-2 border-sky-500/40 pl-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <IncidentStatusBadge status={upd.status} />
                      <span className="font-medium text-white">{upd.author.name}</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {new Date(upd.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-300">{upd.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Metadata & Postmortem */}
        <form onSubmit={handleSaveMeta} className="h-fit rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-white">Command & Postmortem</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300">Incident Commander / Assignee</label>
              <select
                disabled={!canWrite}
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-white disabled:opacity-60"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Root Cause Analysis</label>
              <textarea
                disabled={!canWrite}
                rows={4}
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="Document technical root cause and preventative follow-up actions..."
                className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1 border-t border-border pt-3 text-[11px] text-slate-400">
              <p>Opened: {new Date(incident.createdAt).toLocaleString()}</p>
              {incident.acknowledgedAt && <p>Acknowledged: {new Date(incident.acknowledgedAt).toLocaleString()}</p>}
              {incident.resolvedAt && <p>Resolved: {new Date(incident.resolvedAt).toLocaleString()}</p>}
            </div>

            {canWrite && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Save Assignment & RCA
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default function IncidentDetailPage() {
  return (
    <ProtectedRoute>
      <IncidentDetailContent />
    </ProtectedRoute>
  );
}
