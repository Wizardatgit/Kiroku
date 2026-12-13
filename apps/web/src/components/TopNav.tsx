'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Moon, Search, Sparkles } from 'lucide-react';
import { useKiroku } from '@/lib/store';
import { toProfileHref } from '@/lib/status';

export function TopNav() {
  const pathname = usePathname();
  const {
    profile,
    setSearchOpen,
    isConfigured,
    isDemoMode,
    authUserId,
    signOut,
    darkTheme,
    toggleDarkTheme,
  } = useKiroku();

  const hasAccount = Boolean(authUserId) || isDemoMode;
  const profileHref = hasAccount ? toProfileHref(profile.username) : '/login';
  const navItems = [
    { href: '/', label: 'Discover', active: pathname === '/' },
    { href: '/library', label: 'Library', active: pathname.startsWith('/library') },
    { href: '/schedule', label: 'Schedule', active: pathname.startsWith('/schedule') },
    { href: profileHref, label: 'Profile', active: pathname.startsWith('/u') },
    { href: '/import', label: 'Import', active: pathname.startsWith('/import') },
  ];

  const isNavy = darkTheme === 'navy';

  return (
    <header className="sticky top-0 z-30 w-full sticky-header-backdrop border-b border-[var(--k-border)]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-3 pb-2.5 space-y-2">
        <nav
          aria-label="Primary navigation"
          className={`px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 transition-all ${
            isNavy
              ? 'rounded-xl bg-[var(--k-glass)] border border-[var(--k-border)] shadow-md'
              : 'glass-chrome rounded-full shadow-lg'
          }`}
        >
          <div className="flex items-center gap-5 lg:gap-7 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 text-xl sm:text-2xl font-bold tracking-[-0.03em] text-[var(--k-text)] shrink-0"
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-[var(--k-accent)] shadow-[0_0_10px_var(--k-accent)]"
              />
              <span>Kiroku</span>
            </Link>
            <div className="hidden lg:flex items-center gap-5 text-sm">
              {navItems.map((item) => (
                <Link
                  key={item.label}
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

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleDarkTheme}
              aria-label={`Switch theme (current: ${isNavy ? 'Midnight Navy' : 'Liquid Cinema'})`}
              title={isNavy ? 'Theme: Midnight Navy (click for Liquid)' : 'Theme: Liquid Cinema (click for Navy)'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] hover:border-[var(--k-accent)] text-xs font-medium text-[var(--k-text-2)] hover:text-[var(--k-text)] transition cursor-pointer"
            >
              {isNavy ? (
                <Moon className="w-3.5 h-3.5 text-[var(--k-accent)]" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[var(--k-accent)]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{isNavy ? 'Navy' : 'Liquid'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2.5 sm:gap-5 px-3 sm:px-3.5 py-1.5 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] text-xs text-[var(--k-text-2)] hover:border-[var(--k-accent)] transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Search anime...</span>
                <span className="sm:hidden">Search</span>
              </span>
              <kbd className="hidden sm:inline text-[11px] font-semibold text-[var(--k-text-3)] font-mono">
                ⌘K
              </kbd>
            </button>

            {isConfigured && !authUserId ? (
              <Link
                href="/login"
                className="px-3.5 py-1.5 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold hover:opacity-90 transition whitespace-nowrap"
              >
                Sign In
              </Link>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  href={profileHref}
                  className="px-3.5 py-1.5 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold hover:opacity-90 transition whitespace-nowrap"
                >
                  @{profile.username}
                </Link>
                {authUserId && (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    aria-label="Sign out"
                    title="Sign out"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] hover:border-rose-400/50 text-xs font-medium text-[var(--k-text-2)] hover:text-rose-300 transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">Sign Out</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </nav>

        {/* Mobile & tablet compact pill bar cleanly contained inside sticky header */}
        <div className="lg:hidden grid grid-cols-5 gap-1 pb-0.5">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`px-1 py-1 rounded-full text-[11px] font-medium text-center truncate border ${
                item.active
                  ? 'bg-[var(--k-accent-solid)] text-white border-transparent font-semibold'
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
