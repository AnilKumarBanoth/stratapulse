'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, ExternalLink } from 'lucide-react';
import { getApiRootUrl } from '@/lib/api';

export function Footer() {
  const apiDocsUrl = `${getApiRootUrl()}/api/docs`;

  return (
    <footer className="border-t border-border/80 bg-surface/60">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <Activity className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">StrataPulse Cloud Reliability Platform</p>
            <p className="text-xs text-slate-400">
              Multi-region service observability, synthetic health probing & incident command.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400">
          <Link href="/" className="hover:text-sky-300">
            Public Status
          </Link>
          <Link href="/dashboard" className="hover:text-sky-300">
            Command Center
          </Link>
          <Link href="/services" className="hover:text-sky-300">
            Service Catalog
          </Link>
          <Link href="/incidents" className="hover:text-sky-300">
            Incidents
          </Link>
          <a
            href={apiDocsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
          >
            OpenAPI Docs
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </footer>
  );
}
