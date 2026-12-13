'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useKiroku } from '@/lib/store';
import { toProfileHref } from '@/lib/status';

export default function LoginPage() {
  const router = useRouter();
  const { isConfigured, supabase, authUserId, profile, signOut, showToast } = useKiroku();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'password' | 'signup' | 'magic'>('password');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setFeedback(null);
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname.replace(/\/login\/?$/, '/')}`
        : undefined;
    try {
      if (mode === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: redirectTo },
        });
        if (error) throw error;
        setFeedback('Magic link sent! Check your email inbox.');
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) throw error;
        if (data.session) {
          showToast('Account created and signed in');
          router.push('/');
        } else {
          setFeedback('Account created! Check your email inbox to confirm, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        showToast('Signed in to Kiroku');
        router.push('/');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-8 sm:py-14 space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em]">Sign in to Kiroku</h1>
        <p className="text-xs sm:text-sm text-[var(--k-text-2)]">
          Sync your anime library, collections, and stats across web and mobile.
        </p>
      </div>

      {!isConfigured ? (
        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-6 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--k-accent-soft)] border border-[var(--k-accent)]/30 text-xs font-semibold text-[var(--k-accent)]">
            Demo Mode Active
          </div>
          <p className="text-sm text-[var(--k-text-2)] leading-relaxed">
            <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> are
            not configured yet. Kiroku is running in full local Demo Mode with live AniList
            discovery and browser persistence.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <Link
              href="/"
              className="px-4 py-2 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold hover:opacity-90"
            >
              Explore Discover →
            </Link>
            <Link
              href="/library"
              className="px-4 py-2 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] text-xs font-semibold"
            >
              Open Library
            </Link>
          </div>
        </div>
      ) : authUserId ? (
        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-6 space-y-4 text-center">
          <div className="text-sm font-semibold">
            Signed in as{' '}
            <Link href={toProfileHref(profile.username)} className="text-[var(--k-accent)] hover:underline">
              @{profile.username}
            </Link>
          </div>
          <div className="flex items-center justify-center gap-3">
            <Link
              href="/library"
              className="px-4 py-2 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold hover:opacity-90"
            >
              Go to Library
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="px-4 py-2 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] text-xs font-semibold cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-6 space-y-4"
        >
          <div className="inline-flex rounded-full bg-[var(--k-bg)] border border-[var(--k-border)] p-1 text-xs w-full">
            {(
              [
                ['password', 'Sign In'],
                ['signup', 'Sign Up'],
                ['magic', 'Magic Link'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={`flex-1 py-1.5 rounded-full font-semibold cursor-pointer ${
                  mode === key ? 'bg-[var(--k-accent-solid)] text-white' : 'text-[var(--k-text-2)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-xs font-medium text-[var(--k-text-2)]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--k-bg)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
            />
          </div>

          {(mode === 'password' || mode === 'signup') && (
            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-xs font-medium text-[var(--k-text-2)]">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                minLength={mode === 'signup' ? 6 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--k-bg)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
              />
            </div>
          )}

          {feedback && (
            <div className="rounded-xl bg-[var(--k-accent-soft)] border border-[var(--k-accent)]/30 px-3.5 py-2.5 text-xs text-[var(--k-accent)]">
              {feedback}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-full bg-[var(--k-accent-solid)] text-white text-sm font-semibold cursor-pointer disabled:opacity-60 hover:opacity-90"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'magic'
                ? 'Send Magic Link'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Sign In'}
          </button>
        </form>
      )}
    </div>
  );
}
