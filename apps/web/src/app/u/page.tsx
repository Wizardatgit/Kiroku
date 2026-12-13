'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogOut, Pencil, Plus, Trash2, X } from 'lucide-react';
import { getPublicProfileData, type PublicProfileData } from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { toProfileHref, toTitleHref } from '@/lib/status';
import { PosterArtwork } from '@/components/PosterArtwork';
import { ActivityHeatmap } from '@/components/ActivityHeatmap';

function ProfileFallback() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-28 rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)]" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)]"
          />
        ))}
      </div>
    </div>
  );
}

function PublicProfileInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    supabase,
    isDemoMode,
    authUserId,
    profile: localProfile,
    entries: localEntries,
    stats: localStats,
    heatmap: localHeatmap,
    collections: localCollections,
    mediaMap,
    updateProfile,
    addCollection,
    removeCollection,
    toggleCollectionItem,
    signOut,
    showToast,
  } = useKiroku();

  const rawUserParam = searchParams.get('user');
  const trimmedUserParam = rawUserParam ? decodeURIComponent(rawUserParam).trim() : '';
  const hasSignedInAccount = Boolean(authUserId) || isDemoMode;
  const username = trimmedUserParam || (hasSignedInAccount ? localProfile.username : '');

  const [remoteData, setRemoteData] = useState<PublicProfileData | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(supabase && username));
  const [copied, setCopied] = useState(false);

  const [editingProfile, setEditingProfile] = useState(false);
  const [draftUsername, setDraftUsername] = useState('');
  const [draftDisplayName, setDraftDisplayName] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [draftIsPublic, setDraftIsPublic] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [newColOpen, setNewColOpen] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);

  const isOwnLocal = Boolean(hasSignedInAccount && username.toLowerCase() === localProfile.username.toLowerCase());

  useEffect(() => {
    if (!supabase || !username) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getPublicProfileData(supabase, username)
      .then((data) => {
        if (!cancelled) setRemoteData(data);
      })
      .catch(() => {
        if (!cancelled) setRemoteData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, username]);

  const data: PublicProfileData | null =
    remoteData ??
    (hasSignedInAccount && (isOwnLocal || !supabase)
      ? {
          profile: localProfile,
          entries: localEntries,
          favorites: localEntries.filter((e) => e.isFavorite),
          stats: localStats,
          heatmap: localHeatmap,
          collections: localCollections,
        }
      : null);

  if (!username) {
    return (
      <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-4">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em]">
          Sign in to claim your @username Chronicle
        </h1>
        <p className="text-xs sm:text-sm text-[var(--k-text-2)] max-w-md mx-auto">
          Create a Kiroku account to unlock your public shareable profile, 52-week watch heatmap,
          and curated anime collections.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/login"
            className="px-5 py-2.5 rounded-full bg-[var(--k-accent-solid)] text-white text-xs sm:text-sm font-semibold hover:opacity-90 transition"
          >
            Sign In / Create Account →
          </Link>
          <Link
            href={toProfileHref('hello')}
            className="px-4 py-2.5 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] text-xs sm:text-sm font-medium"
          >
            View Example (@hello)
          </Link>
        </div>
      </div>
    );
  }

  const isOwner = Boolean(
    data && ((isDemoMode && isOwnLocal) || (Boolean(authUserId) && data.profile.id === authUserId)),
  );

  async function handleCopyLink() {
    const activeUser = (isOwner ? localProfile.username : data?.profile.username) ?? username;
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?user=${encodeURIComponent(activeUser)}`
        : '';
    if (shareUrl && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopied(true);
    showToast('Copied public profile link!');
    setTimeout(() => setCopied(false), 1800);
  }

  function openProfileEditor() {
    if (!data) return;
    const current = isOwner ? localProfile : data.profile;
    setDraftUsername(current.username);
    setDraftDisplayName(current.displayName ?? '');
    setDraftBio(current.bio ?? '');
    setDraftIsPublic(current.isPublic);
    setProfileError(null);
    setEditingProfile((v) => !v);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!data || savingProfile) return;
    setSavingProfile(true);
    setProfileError(null);
    const previousUsername = data.profile.username;

    try {
      const res = await updateProfile({
        username: draftUsername,
        displayName: draftDisplayName.trim() ? draftDisplayName.trim() : null,
        bio: draftBio.trim() ? draftBio.trim() : null,
        isPublic: draftIsPublic,
      });

      if (!res.ok) {
        setProfileError(res.error);
        return;
      }

      setRemoteData((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      setEditingProfile(false);
      if (res.profile.username !== previousUsername) {
        router.replace(toProfileHref(res.profile.username));
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCreateCollection(e: React.FormEvent) {
    e.preventDefault();
    const title = newColTitle.trim();
    if (!title || creatingCol) return;
    setCreatingCol(true);
    try {
      const created = await addCollection(title, newColDesc.trim() ? newColDesc.trim() : null);
      if (created) {
        setNewColTitle('');
        setNewColDesc('');
        setNewColOpen(false);
      }
    } finally {
      setCreatingCol(false);
    }
  }

  if (loading && !data) {
    return <ProfileFallback />;
  }

  if (!data) {
    return (
      <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-3">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Profile Not Found</h1>
        <p className="text-sm text-[var(--k-text-2)]">
          @{username} either does not exist or their profile is private.
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-[var(--k-accent)] hover:underline">
          ← Return to Discover
        </Link>
      </div>
    );
  }

  const profile = isOwner ? localProfile : data.profile;
  const stats = isOwner ? localStats : data.stats;
  const heatmap = isOwner ? localHeatmap : data.heatmap;
  const favorites = isOwner ? localEntries.filter((e) => e.isFavorite) : data.favorites;
  const collections = isOwner ? localCollections : data.collections;

  const maxGenre = stats.topGenres[0]?.count || 1;
  const maxScoreBucket = Math.max(1, ...stats.scoreDistribution.map((b) => b.count));
  const ratedCount = stats.scoreDistribution.reduce((sum, b) => sum + b.count, 0);

  return (
    <div className="space-y-6">
      <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em]">
              {profile.displayName || profile.username} · @{profile.username}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--k-accent-soft)] border border-[var(--k-accent)]/30 text-[var(--k-accent)]">
              {profile.isPublic ? 'Public Profile' : 'Private Profile'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--k-text-2)]">
            {profile.bio || `@${profile.username} · Anime Chronicle`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {isOwner && (
            <button
              type="button"
              onClick={openProfileEditor}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] hover:border-[var(--k-accent)] text-xs font-semibold cursor-pointer transition"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              {editingProfile ? 'Close Editor' : 'Edit Profile'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="px-4 py-2 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer transition hover:opacity-90"
          >
            {copied ? '✓ Link Copied!' : 'Copy Share Link'}
          </button>
          {isOwner && authUserId && (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] hover:border-rose-400/50 text-xs font-semibold text-[var(--k-text-2)] hover:text-rose-300 cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign Out
            </button>
          )}
        </div>
      </div>

      {/* Owner-only Edit Profile Panel */}
      {isOwner && editingProfile && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-accent)]/40 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Profile Settings</h2>
            <span className="text-xs text-[var(--k-text-3)] tabular-nums">
              {toProfileHref(draftUsername.trim() || '...')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="profile-username" className="text-xs font-medium text-[var(--k-text-2)]">
                Username
              </label>
              <input
                id="profile-username"
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={draftUsername}
                onChange={(e) => setDraftUsername(e.target.value)}
                placeholder="esh"
                className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--k-bg)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
              />
              <div className="text-[11px] text-[var(--k-text-3)]">
                Public URL:{' '}
                <span className="text-[var(--k-accent)]">
                  {toProfileHref(draftUsername.trim() || 'username')}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-display-name" className="text-xs font-medium text-[var(--k-text-2)]">
                Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                maxLength={60}
                value={draftDisplayName}
                onChange={(e) => setDraftDisplayName(e.target.value)}
                placeholder="Your display name"
                className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--k-bg)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-bio" className="text-xs font-medium text-[var(--k-text-2)]">
              Bio
            </label>
            <textarea
              id="profile-bio"
              rows={2}
              maxLength={280}
              value={draftBio}
              onChange={(e) => setDraftBio(e.target.value)}
              placeholder="Anime Chronicle · Favorite genres, studios, or watch goals"
              className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--k-bg)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--k-bg)] border border-[var(--k-border)] px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-[var(--k-text)]">Public Profile</div>
              <div className="text-[11px] text-[var(--k-text-2)]">
                Allow anyone with your link to view your anime stats, heatmap, and collections.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draftIsPublic}
              aria-label="Public Profile"
              onClick={() => setDraftIsPublic((v) => !v)}
              className={`relative w-11 h-6 rounded-full transition cursor-pointer ${
                draftIsPublic ? 'bg-[var(--k-accent-solid)]' : 'bg-[var(--k-subtle)] border border-[var(--k-border)]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                  draftIsPublic ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {profileError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-300">
              {profileError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingProfile(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-[var(--k-text-2)] hover:text-[var(--k-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

      {/* 4 Taste Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: 'TOTAL TITLES',
            value: String(stats.totalTitles),
            caption: `${stats.completedTitles} completed · ${stats.watchingTitles} watching`,
          },
          {
            label: 'EPISODES LOGGED',
            value: stats.totalEpisodes.toLocaleString(),
            caption: 'Updates live when you click +1',
          },
          {
            label: 'TIME WATCHED',
            value: `${stats.watchDays} Days`,
            caption: `${Math.round(stats.watchMinutes / 60).toLocaleString()} hours total runtime`,
          },
          {
            label: 'MEAN SCORE',
            value: stats.meanScore != null ? stats.meanScore.toFixed(2) : '—',
            caption: `${ratedCount} rated titles`,
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-4 sm:p-5"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--k-text-3)]">
              {card.label}
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1">{card.value}</div>
            <div className="text-xs text-[var(--k-text-2)] mt-1">{card.caption}</div>
          </div>
        ))}
      </div>

      {/* 52-Week Activity Heatmap */}
      <ActivityHeatmap heatmap={heatmap} />

      {/* Top Genres + 0-10 Score Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 space-y-3">
          <h2 className="text-sm sm:text-base font-semibold">Top Genres</h2>
          {stats.topGenres.length === 0 ? (
            <p className="text-xs text-[var(--k-text-2)]">Track titles to reveal your top genres.</p>
          ) : (
            <div className="space-y-2.5">
              {stats.topGenres.slice(0, 6).map((g) => (
                <div key={g.genre} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{g.genre}</span>
                    <span className="text-[var(--k-text-2)] tabular-nums">
                      {g.count} titles{g.meanScore != null ? ` · ★ ${g.meanScore.toFixed(1)}` : ''}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--k-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--k-accent)]"
                      style={{ width: `${Math.round((g.count / maxGenre) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 space-y-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-semibold">0–10 Score Distribution</h2>
            <span className="text-xs text-[var(--k-text-3)] tabular-nums">{ratedCount} scored</span>
          </div>
          <div className="grid grid-cols-11 gap-1.5 items-end h-36 pt-4">
            {stats.scoreDistribution.map((b) => {
              const heightPct = b.count === 0 ? 6 : Math.max(14, Math.round((b.count / maxScoreBucket) * 100));
              return (
                <div key={b.bucket} className="flex flex-col items-center justify-end h-full gap-1.5">
                  <span className="text-[10px] text-[var(--k-text-3)] tabular-nums">
                    {b.count > 0 ? b.count : ''}
                  </span>
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      b.count > 0 ? 'bg-[var(--k-accent)]' : 'bg-[var(--k-subtle)]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[11px] font-medium text-[var(--k-text-2)] tabular-nums">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Custom Collections */}
      <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-semibold">Custom Collections</h2>
          {isOwner && (
            <button
              type="button"
              onClick={() => setNewColOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] hover:border-[var(--k-accent)] text-xs font-semibold cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New Collection
            </button>
          )}
        </div>

        {isOwner && newColOpen && (
          <form
            onSubmit={(e) => void handleCreateCollection(e)}
            className="rounded-xl bg-[var(--k-bg)] border border-[var(--k-border)] p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="text"
              required
              maxLength={60}
              value={newColTitle}
              onChange={(e) => setNewColTitle(e.target.value)}
              placeholder="Collection title (e.g. Comfort Watch)"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
            />
            <input
              type="text"
              maxLength={140}
              value={newColDesc}
              onChange={(e) => setNewColDesc(e.target.value)}
              placeholder="Optional description"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setNewColOpen(false)}
                className="px-3 py-2 rounded-lg text-xs text-[var(--k-text-2)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingCol || !newColTitle.trim()}
                className="px-4 py-2 rounded-lg bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingCol ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        )}

        {collections.length === 0 ? (
          <p className="text-xs text-[var(--k-text-2)]">
            No curated collections yet.{isOwner ? ' Click "+ New Collection" or add titles from any anime detail page.' : ''}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {collections.map((col) => {
              const items = col.items ?? [];
              return (
                <div
                  key={col.id}
                  className="p-4 rounded-xl bg-[var(--k-alt)] border border-[var(--k-border)] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{col.title}</div>
                      {col.description && (
                        <div className="text-xs text-[var(--k-text-2)] mt-0.5">{col.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--k-surface)] border border-[var(--k-border)] tabular-nums">
                        {items.length}
                      </span>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => void removeCollection(col.id)}
                          aria-label={`Delete ${col.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium text-rose-400 hover:bg-rose-500/15 border border-transparent hover:border-rose-500/30 cursor-pointer transition"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <div className="text-xs text-[var(--k-text-3)]">
                      No anime added yet.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((item) => {
                        const media =
                          item.entry?.media ??
                          (item.entry ? mediaMap[item.entry.mediaId] : undefined);
                        const label = media?.title ?? item.entry?.mediaId ?? 'Anime';
                        const href = media ? toTitleHref(media.id) : null;
                        return (
                          <div
                            key={item.id}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--k-surface)] border border-[var(--k-border)] pl-2.5 pr-1.5 py-1 text-xs max-w-full"
                          >
                            {href ? (
                              <Link
                                href={href}
                                className="font-medium text-[var(--k-text)] hover:text-[var(--k-accent)] truncate max-w-[180px]"
                              >
                                {label}
                              </Link>
                            ) : (
                              <span className="font-medium text-[var(--k-text)] truncate max-w-[180px]">
                                {label}
                              </span>
                            )}
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => void toggleCollectionItem(col.id, item.entryId)}
                                aria-label={`Remove ${label} from ${col.title}`}
                                className="p-0.5 rounded-full text-[var(--k-text-3)] hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer transition"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Favorites */}
      <section>
        <h2 className="text-base font-semibold mb-3">Pinned Favorites ({favorites.length})</h2>
        {favorites.length === 0 ? (
          <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-6 text-xs text-[var(--k-text-2)]">
            No pinned favorites yet. Heart any title on its detail page to pin it here.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {favorites.map((fav) => {
              const media = fav.media ?? mediaMap[fav.mediaId];
              if (!media) return null;
              const hue = media.accentColor || 'var(--k-accent)';
              return (
                <Link
                  key={fav.id}
                  href={toTitleHref(media.id)}
                  style={{ '--hover-hue': hue } as React.CSSProperties}
                  className="m-grid-card flex flex-col gap-2"
                >
                  <div className="relative aspect-[2/3] rounded-[var(--k-radius)] overflow-hidden border border-[var(--k-border)] bg-[var(--k-surface)]">
                    <PosterArtwork
                      mediaId={media.id}
                      title={media.title}
                      imageUrl={media.posterUrl}
                      className="m-poster-img"
                    />
                    {(media.format || media.releaseYear) && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold uppercase text-white tabular-nums">
                        {media.format ?? media.releaseYear}
                      </span>
                    )}
                    {fav.score != null && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 text-[11px] font-semibold text-amber-300 tabular-nums">
                        ★ {fav.score.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold line-clamp-1 m-card-title">
                    {media.title}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function PublicProfilePage() {
  return (
    <Suspense fallback={<ProfileFallback />}>
      <PublicProfileInner />
    </Suspense>
  );
}
