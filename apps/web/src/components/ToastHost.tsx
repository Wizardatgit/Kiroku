'use client';

import React from 'react';
import { useKiroku } from '@/lib/store';

export function ToastHost() {
  const { toast } = useKiroku();
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full glass-chrome text-xs font-semibold text-[var(--k-text)] shadow-xl pointer-events-none"
    >
      {toast}
    </div>
  );
}
