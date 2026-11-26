'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { RoleBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiRequest } from '@/lib/api';
import { AuditLogItem, PaginationMeta, Role, User } from '@/lib/types';

function TeamAndAuditContent() {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const canViewAudit = user?.role === 'ADMIN' || user?.role === 'ENGINEER';

  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPagination, setAuditPagination] = useState<PaginationMeta>({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [resourceFilter, setResourceFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const userRes = await apiRequest<{ users: User[] }>('/users');
      setUsers(userRes.users);

      if (canViewAudit) {
        const params = new URLSearchParams({ limit: '15' });
        if (resourceFilter) params.set('resourceType', resourceFilter);
        const auditRes = await apiRequest<{ items: AuditLogItem[]; pagination: PaginationMeta }>(
          `/audit-logs?${params.toString()}`
        );
        setAuditLogs(auditRes.items);
        setAuditPagination(auditRes.pagination);
      }
    } catch (err) {
      notify('Load error', err instanceof Error ? err.message : 'Unable to fetch directory', 'error');
    } finally {
      setLoading(false);
    }
  }, [canViewAudit, resourceFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRoleChange = async (targetUserId: string, role: Role) => {
    try {
      await apiRequest(`/users/${targetUserId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      notify('Role updated', `Assigned ${role}`, 'success');
      await loadData();
    } catch (err) {
      notify('RBAC error', err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Team RBAC & Audit Trail</h1>
        <p className="text-sm text-slate-400">
          Least-privilege role management and immutable operational security logging.
        </p>
      </div>

      {/* Team Directory */}
      <section className="mt-6 rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-sky-400" />
          <h2 className="text-base font-semibold text-white">Engineering & Stakeholder Directory</h2>
        </div>

        {loading ? (
          <div className="mt-4 h-32 animate-pulse rounded-xl bg-canvas/50" />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-slate-400">
                <tr>
                  <th className="pb-3">Name</th>
                  <th className="pb-3">Email</th>
                  <th className="pb-3">Title</th>
                  <th className="pb-3">Role</th>
                  {isAdmin && <th className="pb-3">Manage Role</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {users.map((member) => (
                  <tr key={member.id}>
                    <td className="py-3 font-medium text-white">{member.name}</td>
                    <td className="py-3 font-mono text-slate-300">{member.email}</td>
                    <td className="py-3 text-slate-400">{member.jobTitle ?? '—'}</td>
                    <td className="py-3">
                      <RoleBadge role={member.role} />
                    </td>
                    {isAdmin && (
                      <td className="py-3">
                        <select
                          aria-label={`Change role for ${member.email}`}
                          disabled={member.id === user?.id}
                          value={member.role}
                          onChange={(e) => handleRoleChange(member.id, e.target.value as Role)}
                          className="rounded-lg border border-border bg-canvas px-2.5 py-1 text-xs text-white disabled:opacity-40"
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="ENGINEER">ENGINEER</option>
                          <option value="VIEWER">VIEWER</option>
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audit Logs */}
      <section className="mt-6 rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Security & Operations Audit Log</h2>
          </div>
          {canViewAudit && (
            <select
              aria-label="Filter audit logs by resource"
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              className="rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs text-white"
            >
              <option value="">All Resources ({auditPagination.total})</option>
              <option value="Service">Service</option>
              <option value="Incident">Incident</option>
              <option value="User">User</option>
              <option value="Platform">Platform</option>
            </select>
          )}
        </div>

        {!canViewAudit ? (
          <p className="mt-4 rounded-xl border border-border bg-canvas/60 p-4 text-xs text-slate-400">
            Audit logs are restricted to ENGINEER and ADMIN roles under least-privilege policy.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-slate-400">
                <tr>
                  <th className="pb-2.5">Timestamp</th>
                  <th className="pb-2.5">Actor</th>
                  <th className="pb-2.5">Action</th>
                  <th className="pb-2.5">Resource</th>
                  <th className="pb-2.5">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 font-mono text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-slate-200">{log.actorEmail ?? 'system'}</td>
                    <td className="py-2.5 font-mono text-sky-300">{log.action}</td>
                    <td className="py-2.5 text-slate-300">
                      {log.resourceType}
                      {log.resourceId ? ` (${log.resourceId.slice(0, 8)})` : ''}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-400">
                      {log.metadata ? JSON.stringify(log.metadata) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function TeamPage() {
  return (
    <ProtectedRoute>
      <TeamAndAuditContent />
    </ProtectedRoute>
  );
}
