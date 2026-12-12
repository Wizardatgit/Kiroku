'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import { useKiroku } from '@/lib/store';

export function TopNav() {
  const pathname = usePathname();
  const { profile, setSearchOpen, isConfigured, authUserId } = useKiroku();

  const navItems = [
    { href: '/', label: 'Discover', active: pathname === '/' },
    { href: '/library', label: 'Library', active: pathname.startsWith('/library') },
    { href: '/schedule', label: 'Schedule', active: pathname.startsWith('/schedule') },
    { href: `/u/${profile.username}`, label: 'Profile', active: pathname.startsWith('/u/') },
    { href: '/import', label: 'Import', active: pathname.startsWith('/import') },
  ];

  return (
    <header className="sticky top-0 z-30 w-full sticky-header-backdrop border-b border-[var(--k-border)]/60">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-3 pb-2.5 space-y-2">
        <nav
          aria-label="Primary navigation"
          className="glass-chrome rounded-full px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 shadow-lg"
        >
          <div className="flex items-center gap-5 lg:gap-7 min-w-0">
            <Link
              href="/"
              className="font-editorial text-2xl tracking-tight text-[var(--k-text)] shrink-0"
            >
              Kiroku
            </Link>
            <div className="hidden md:flex items-center gap-5 text-sm">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`transition whitespace-nowrap ${
                    item.active
                      ? 'font-semibold text-[var(--k-text)]'
                      : 'text-[var(--k-text-2)] hover:text-[var(--k-text)]'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-3 sm:gap-6 px-3.5 py-1.5 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] text-xs text-[var(--k-text-2)] hover:border-[var(--k-accent)] transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Search anime...</span>
                <span className="sm:hidden">Search</span>
              </span>
              <kbd className="hidden sm:inline text-[11px] font-semibold text-[var(--k-text-3)] font-sans">
                ⌘K
              </kbd>
            </button>

            {isConfigured && !authUserId ? (
              <Link
                href="/login"
                className="px-3.5 py-1.5 rounded-full bg-[var(--k-accent)] text-white text-xs font-semibold hover:opacity-90 transition"
              >
                Sign In
              </Link>
            ) : (
              <Link
                href={`/u/${profile.username}`}
                className="px-3.5 py-1.5 rounded-full bg-[var(--k-accent)] text-white text-xs font-semibold hover:opacity-90 transition whitespace-nowrap"
              >
                @{profile.username}
              </Link>
            )}
          </div>
        </nav>

        {/* Mobile compact pill bar cleanly contained inside sticky header */}
        <div className="md:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border ${
                item.active
                  ? 'bg-[var(--k-accent)] text-white border-transparent font-semibold'
                  : 'bg-[var(--k-surface)] border-[var(--k-border)] text-[var(--k-text-2)]'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}
