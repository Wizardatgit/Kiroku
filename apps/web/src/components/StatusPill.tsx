'use client';

import React from 'react';
import type { EntryStatus } from '@kiroku/shared';
import { STATUS_META } from '@/lib/status';

export function StatusPill({
  status,
  compact = false,
}: {
  status: EntryStatus;
  compact?: boolean;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.plan;
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--k-subtle)] border border-[var(--k-border)] whitespace-nowrap"
      style={{ color: meta.color }}
    >
      <span aria-hidden="true">{meta.icon}</span>
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
