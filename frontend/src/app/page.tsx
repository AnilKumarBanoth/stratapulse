'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Database,
  Globe,
  RefreshCw,
  Shield,
  Zap,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { IncidentItem, ServiceItem } from '@/lib/types';
import { IncidentStatusBadge, ServiceStatusBadge, SeverityBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';

interface PublicStatusData {
  overallStatus: 'OPERATIONAL' | 'DEGRADED' | 'OUTAGE';
  services: ServiceItem[];
  activeIncidents: IncidentItem[];
  generatedAt: string;
}

export default function HomePage() {
  const { user } = useAuth();
  const [data, setData] = useState<PublicStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiRequest<PublicStatusData>('/status/public', { skipAuthRetry: true });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach StrataPulse status API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const bannerConfig =
    data?.overallStatus === 'OUTAGE'
      ? {
          bg: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
          icon: AlertTriangle,
          title: 'Active Service Disruption Detected',
          subtitle: 'Engineering teams are actively mitigating impacted production services.',
        }
      : data?.overallStatus === 'DEGRADED'
        ? {
            bg: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
            icon: AlertTriangle,
            title: 'Partial Performance Degradation',
            subtitle: 'One or more services are experiencing elevated latency.',
          }
        : {
            bg: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
            icon: CheckCircle2,
            title: 'All Public Systems Operational',
            subtitle: 'Synthetic probes and multi-region health checks are nominal.',
          };

  const BannerIcon = bannerConfig.icon;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-surface via-canvas to-elevated p-8 shadow-2xl sm:p-12">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
            <Cloud className="h-3.5 w-3.5" />
            Cloud-Native AWS Reliability & Incident Operations
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Real-time service observability & <span className="text-sky-400">incident command</span>.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">
            StrataPulse unifies microservice health probing, SLO alert rules, incident response timelines, and
            role-based audit governance in one production-grade cloud platform.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/25 transition hover:bg-sky-400"
              >
                Open Command Center
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/25 transition hover:bg-sky-400"
                >
                  Launch Live Demo
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold text-white transition hover:border-sky-500/50"
                >
                  Create Engineer Account
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Overall Status Banner */}
      <section className="mt-8">
        <div className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center ${bannerConfig.bg}`}>
          <div className="flex items-start gap-3">
            <BannerIcon className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-white">
                {loading ? 'Querying live service telemetry...' : bannerConfig.title}
              </h2>
              <p className="text-xs opacity-90">{bannerConfig.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadStatus}
            disabled={loading}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-white/15 bg-black/20 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-black/35 disabled:opacity-50 sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
        </div>
      </section>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Active Public Incidents */}
      {data && data.activeIncidents.length > 0 && (
        <section className="mt-8">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Active Public Incidents ({data.activeIncidents.length})
          </h3>
          <div className="space-y-3">
            {data.activeIncidents.map((inc) => (
              <div key={inc.id} className="rounded-2xl border border-amber-500/30 bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-slate-400">{inc.code}</span>
                    <SeverityBadge severity={inc.severity} />
                    <IncidentStatusBadge status={inc.status} />
                  </div>
                  <span className="text-xs text-slate-400">Service: {inc.service?.name}</span>
                </div>
                <h4 className="mt-2 text-base font-semibold text-white">{inc.title}</h4>
                {inc.updates && inc.updates[0] && (
                  <p className="mt-2 text-xs text-slate-300">
                    Latest update: {inc.updates[0].message}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Public Service Status Grid */}
      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold text-white">Live Service Telemetry</h3>
            <p className="text-xs text-slate-400">
              Real-time synthetic probe availability & latency across production regions
            </p>
          </div>
          {data && (
            <span className="font-mono text-xs text-slate-400">
              Updated {new Date(data.generatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        {loading && !data ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-2xl border border-border bg-surface/70 p-5" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(data?.services ?? []).map((svc) => (
              <article
                key={svc.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 transition hover:border-sky-500/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-white">{svc.name}</h4>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {svc.region} · {svc.tier.replace('_', ' ')}
                      </p>
                    </div>
                    <ServiceStatusBadge status={svc.status} />
                  </div>
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">{svc.description}</p>
                </div>

                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      Uptime <strong className="text-white">{svc.uptimePercent ?? 100}%</strong>
                    </span>
                    <span className="font-mono text-slate-400">{svc.avgLatencyMs ?? 0} ms avg</span>
                  </div>
                  <div className="flex h-6 items-end gap-1" title="Recent synthetic probe history">
                    {(svc.recentChecks ?? []).length === 0 ? (
                      <div className="h-2 w-full rounded bg-slate-800" />
                    ) : (
                      (svc.recentChecks ?? []).map((chk, idx) => (
                        <div
                          key={idx}
                          title={`${chk.ok ? 'OK' : 'FAIL'} · ${chk.latencyMs}ms`}
                          className={`flex-1 rounded-sm transition-all ${
                            chk.ok ? 'bg-emerald-500/80 hover:bg-emerald-400' : 'bg-rose-500/85 hover:bg-rose-400'
                          }`}
                          style={{
                            height: `${Math.min(100, Math.max(30, Math.round((chk.latencyMs / 1000) * 100)))}%`,
                          }}
                        />
                      ))
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Architecture Highlights */}
      <section className="mt-14 grid gap-4 md:grid-cols-4">
        {[
          {
            icon: Zap,
            title: 'Synthetic Probing',
            desc: 'Instant HTTP/TLS health probes with automatic alert rule evaluation & incident creation.',
          },
          {
            icon: Activity,
            title: 'Incident Lifecycle',
            desc: 'Structured SEV1–SEV4 triage, chronological responder timelines, and MTTR analytics.',
          },
          {
            icon: Database,
            title: 'PostgreSQL + Prisma',
            desc: 'Indexed relational schema, transactional updates, migrations, and Multi-AZ RDS readiness.',
          },
          {
            icon: Shield,
            title: 'Zero-Trust RBAC',
            desc: 'JWT rotation, bcrypt hashing, SSRF probe guards, rate limiting, and immutable audit logs.',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="rounded-2xl border border-border bg-surface/80 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <Icon className="h-5 w-5" />
              </div>
              <h4 className="mt-4 text-sm font-semibold text-white">{card.title}</h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{card.desc}</p>
            </div>
          );
        })}
      </section>
    </div>
  );
}
