import assert from 'node:assert/strict';
import test from 'node:test';
import {
  UpdateProfileInputSchema,
  UpsertEntryInputSchema,
  buildActivityHeatmap,
  computeTasteStats,
  getAnimeDetailBundle,
  getAnimeEpisodesAndRecommendations,
  getTrendingAndSeasonal,
  incrementProgress,
  parseMalXml,
  parseMediaId,
  upsertEntry,
  type ActivityLog,
  type KirokuSupabaseClient,
  type MediaItem,
  type TrackerEntry,
} from '../src/index.ts';

type Row = Record<string, unknown>;

function mockFetch(handler: (body: { query: string; variables: Record<string, unknown> }) => unknown): typeof fetch {
  return (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    return new Response(JSON.stringify(handler(body)), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
}

/** Client that fails the test if any I/O is attempted (proves validation runs first). */
function untouchableClient(): KirokuSupabaseClient {
  return new Proxy(
    {},
    {
      get() {
        throw new Error('client must not be touched when input validation fails');
      },
    },
  ) as unknown as KirokuSupabaseClient;
}

/** Minimal in-memory Supabase double covering entries / media_cache / activity_logs. */
function createStore() {
  const store: Record<'media_cache' | 'entries' | 'activity_logs', Row[]> = {
    media_cache: [],
    entries: [],
    activity_logs: [],
  };
  const client = {
    from(table: keyof typeof store) {
      const rows = store[table];
      const filters: Array<(r: Row) => boolean> = [];
      let op: 'select' | 'upsert' | 'insert' = 'select';
      let payload: Row[] = [];
      let conflict: string[] = ['id'];

      const run = (): Row[] => {
        if (op === 'upsert') {
          const saved: Row[] = [];
          for (const item of payload) {
            const idx = rows.findIndex((r) => conflict.every((k) => r[k] === item[k]));
            const record = {
              ...(idx >= 0 ? rows[idx] : { id: `${table}-${rows.length + 1}` }),
              ...item,
              updated_at: '2026-12-12T00:00:00Z',
            };
            if (idx >= 0) rows[idx] = record;
            else rows.push(record);
            saved.push(record);
          }
          return saved;
        }
        if (op === 'insert') {
          const inserted = payload.map((item) => ({
            id: `${table}-${rows.length + 1}`,
            logged_on: '2026-12-12',
            created_at: '2026-12-12T00:00:00Z',
            ...item,
          }));
          rows.push(...inserted);
          return inserted;
        }
        return rows.filter((r) => filters.every((f) => f(r)));
      };
      const enrich = (r: Row) =>
        table === 'entries'
          ? { ...r, media_cache: store.media_cache.find((m) => m.id === r.media_id) ?? null }
          : r;

      const builder: Record<string, unknown> = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        upsert(p: Row | Row[], opts?: { onConflict?: string }) {
          op = 'upsert';
          payload = Array.isArray(p) ? p : [p];
          conflict = opts?.onConflict ? opts.onConflict.split(',') : ['id'];
          return builder;
        },
        insert(p: Row | Row[]) {
          op = 'insert';
          payload = Array.isArray(p) ? p : [p];
          return builder;
        },
        maybeSingle: () => Promise.resolve({ data: run().map(enrich)[0] ?? null, error: null }),
        single: () => Promise.resolve({ data: run().map(enrich)[0] ?? null, error: null }),
        then(resolve: (v: { data: unknown; error: null }) => void) {
          resolve({ data: run().map(enrich), error: null });
        },
      };
      return builder;
    },
  };
  return { store, client: client as unknown as KirokuSupabaseClient };
}

function makeMedia(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: 'anilist:100',
    source: 'anilist',
    mediaType: 'anime',
    title: 'QA Show',
    synopsis: null,
    posterUrl: null,
    backdropUrl: null,
    totalUnits: 3,
    runtimeMins: 24,
    genres: ['Action'],
    releaseYear: 2024,
    nextAiringAt: null,
    nextAiringEp: null,
    ...overrides,
  };
}

function makeEntry(overrides: Partial<TrackerEntry> = {}): TrackerEntry {
  return {
    id: 'e1',
    userId: 'u1',
    mediaId: 'anilist:100',
    status: 'watching',
    progress: 0,
    score: null,
    isFavorite: false,
    notes: null,
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

// ───────────────────────── parseMediaId ─────────────────────────

test('parseMediaId rejects malformed, injection-style, empty, and legacy IDs', () => {
  const bad = [
    '',
    ' ',
    'anilist:',
    'anilist:abc',
    'anilist:-5',
    'anilist:1.5',
    'anilist: 12',
    'anilist:12 ',
    'anilist:12\n',
    'ANILIST:12',
    'anilist:1;DROP',
    "anilist:1'; DROP TABLE entries;--",
    'anilist:1 OR 1=1',
    'anilist:1:2',
    'tmdb:movie:550',
    'tmdb:tv:95396',
    'mal:1',
    '12',
  ];
  for (const id of bad) {
    assert.equal(parseMediaId(id), null, `expected null for ${JSON.stringify(id)}`);
  }
  assert.deepEqual(parseMediaId('anilist:1'), { source: 'anilist', mediaType: 'anime', externalId: 1 });
});

// ───────────────────────── schemas ─────────────────────────

test('UpdateProfileInputSchema rejects bad usernames and over-long fields, accepts clean handles', () => {
  const badUsernames = [
    '',
    'a',
    '   ',
    ' a ',
    'has space',
    'bad!',
    'semi;colon',
    'emoji😀name',
    'dot.name',
    'slash/name',
    '<script>',
    'a'.repeat(33),
  ];
  for (const username of badUsernames) {
    assert.equal(
      UpdateProfileInputSchema.safeParse({ username }).success,
      false,
      `username ${JSON.stringify(username)} should be rejected`,
    );
  }

  assert.equal(UpdateProfileInputSchema.safeParse({ username: 'ab' }).success, true);
  assert.equal(UpdateProfileInputSchema.safeParse({ username: 'a'.repeat(32) }).success, true);
  const clean = UpdateProfileInputSchema.parse({ username: 'hello-1_2' });
  assert.equal(clean.username, 'hello-1_2');

  assert.equal(
    UpdateProfileInputSchema.safeParse({ username: 'valid', bio: 'x'.repeat(281) }).success,
    false,
  );
  assert.equal(
    UpdateProfileInputSchema.safeParse({ username: 'valid', bio: 'x'.repeat(280) }).success,
    true,
  );
  assert.equal(
    UpdateProfileInputSchema.safeParse({ username: 'valid', displayName: 'x'.repeat(61) }).success,
    false,
  );
  assert.equal(
    UpdateProfileInputSchema.safeParse({ username: 'valid', displayName: 'x'.repeat(60) }).success,
    true,
  );
});

test('UpsertEntryInputSchema rejects negative progress, out-of-range scores, and invalid statuses', () => {
  const base = { userId: 'u1', mediaId: 'anilist:1', status: 'watching', progress: 1 };
  assert.equal(UpsertEntryInputSchema.safeParse(base).success, true);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, score: 0 }).success, true);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, score: 10 }).success, true);

  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, progress: -1 }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, progress: 1.5 }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, score: -0.1 }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, score: 10.1 }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, score: 11 }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, status: 'rewatching' }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, status: 'COMPLETED' }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, userId: '' }).success, false);
  assert.equal(UpsertEntryInputSchema.safeParse({ ...base, mediaId: '' }).success, false);
});

test('upsertEntry validates before touching the database', async () => {
  const base = { userId: 'u1', mediaId: 'anilist:1', status: 'watching' as const, progress: 1 };
  await assert.rejects(() => upsertEntry(untouchableClient(), { ...base, progress: -3 }));
  await assert.rejects(() => upsertEntry(untouchableClient(), { ...base, score: 11 }));
  await assert.rejects(() => upsertEntry(untouchableClient(), { ...base, score: -1 }));
  await assert.rejects(() =>
    upsertEntry(untouchableClient(), { ...base, status: 'bogus' as unknown as 'watching' }),
  );
});

// ───────────────────────── incrementProgress ─────────────────────────

test('incrementProgress caps at totalUnits, walks plan→watching→completed, and reverts without negative logs', async () => {
  const { store, client } = createStore();
  const media = makeMedia({ totalUnits: 3 });

  await upsertEntry(client, { userId: 'u1', mediaId: media.id, status: 'plan', progress: 0 }, media);
  assert.equal(store.activity_logs.length, 0);

  const first = await incrementProgress(client, { userId: 'u1', mediaId: media.id, delta: 1 });
  assert.equal(first.status, 'watching');
  assert.equal(first.progress, 1);

  const capped = await incrementProgress(client, { userId: 'u1', mediaId: media.id, delta: 50 });
  assert.equal(capped.progress, 3, 'progress must be capped at totalUnits');
  assert.equal(capped.status, 'completed');

  // Further increments at the cap are no-ops: no new log row.
  const logsBeforeNoop = store.activity_logs.length;
  const noop = await incrementProgress(client, { userId: 'u1', mediaId: media.id, delta: 1 });
  assert.equal(noop.progress, 3);
  assert.equal(noop.status, 'completed');
  assert.equal(store.activity_logs.length, logsBeforeNoop);

  const reverted = await incrementProgress(client, { userId: 'u1', mediaId: media.id, delta: -1 });
  assert.equal(reverted.progress, 2);
  assert.equal(reverted.status, 'watching');

  const floored = await incrementProgress(client, { userId: 'u1', mediaId: media.id, delta: -99 });
  assert.equal(floored.progress, 0, 'progress must never go negative');

  assert.deepEqual(
    store.activity_logs.map((l) => l.delta),
    [1, 2],
  );
  for (const log of store.activity_logs) {
    assert.ok((log.delta as number) > 0, 'activity_logs must never contain non-positive deltas');
    assert.ok((log.new_progress as number) >= 0);
  }
});

test('incrementProgress creates a watching entry for unknown media and ignores cap when totalUnits is unknown', async () => {
  const { store, client } = createStore();
  const media = makeMedia({ id: 'anilist:200', totalUnits: null });
  const res = await incrementProgress(client, { userId: 'u1', mediaId: media.id, delta: 4, media });
  assert.equal(res.status, 'watching');
  assert.equal(res.progress, 4);
  assert.equal(store.activity_logs.length, 1);
  assert.equal(store.activity_logs[0].delta, 4);

  // Negative step on a brand-new entry clamps to 0 and logs nothing.
  const { store: s2, client: c2 } = createStore();
  const r2 = await incrementProgress(c2, { userId: 'u1', mediaId: 'anilist:300', delta: -5 });
  assert.equal(r2.progress, 0);
  assert.equal(s2.activity_logs.length, 0);
});

// ───────────────────────── parseMalXml ─────────────────────────

test('parseMalXml handles empty and tag-less input', () => {
  assert.deepEqual(parseMalXml(''), []);
  assert.deepEqual(parseMalXml('   \n  '), []);
  assert.deepEqual(parseMalXml('<myanimelist></myanimelist>'), []);
  assert.deepEqual(parseMalXml('not xml at all'), []);
  // Block without a title is skipped entirely.
  assert.deepEqual(
    parseMalXml('<myanimelist><anime><series_animedb_id>1</series_animedb_id></anime></myanimelist>'),
    [],
  );
});

test('parseMalXml tolerates missing optional tags and defaults safely', () => {
  const rows = parseMalXml(`
    <myanimelist>
      <anime><series_title>Bare Minimum</series_title></anime>
    </myanimelist>`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Bare Minimum');
  assert.equal(rows[0].malId, null);
  assert.equal(rows[0].progress, 0);
  assert.equal(rows[0].score, null);
  assert.equal(rows[0].status, 'plan');
  assert.equal(rows[0].notes, null);
});

test('parseMalXml decodes CDATA + entities, merges duplicate MAL IDs, and maps my_score 0 to null', () => {
  const xml = `
    <myanimelist>
      <anime>
        <series_animedb_id>1</series_animedb_id>
        <series_title><![CDATA[Tom &amp; Jerry: "Chase"]]></series_title>
        <my_watched_episodes>3</my_watched_episodes>
        <my_score>0</my_score>
        <my_status>Watching</my_status>
        <my_comments><![CDATA[]]></my_comments>
      </anime>
      <anime>
        <series_animedb_id>2</series_animedb_id>
        <series_title>Fate &amp; Stay &quot;Night&quot;</series_title>
        <my_watched_episodes>-4</my_watched_episodes>
        <my_score>8</my_score>
        <my_status>2</my_status>
        <my_comments>Great &amp; fun</my_comments>
      </anime>
      <anime>
        <series_animedb_id>1</series_animedb_id>
        <series_title>Tom &amp; Jerry: "Chase"</series_title>
        <my_watched_episodes>9</my_watched_episodes>
        <my_score>0</my_score>
        <my_status>Completed</my_status>
      </anime>
      <anime>
        <series_animedb_id>1</series_animedb_id>
        <series_title>Tom &amp; Jerry: "Chase"</series_title>
        <my_watched_episodes>5</my_watched_episodes>
        <my_score>7</my_score>
        <my_status>Watching</my_status>
      </anime>
    </myanimelist>`;
  const rows = parseMalXml(xml);
  assert.equal(rows.length, 2, 'duplicate MAL IDs must collapse');

  const tom = rows.find((r) => r.malId === 1);
  assert.ok(tom);
  assert.equal(tom.title, 'Tom & Jerry: "Chase"');
  assert.equal(tom.progress, 9, 'higher progress wins');
  assert.equal(tom.status, 'completed', 'higher-priority status wins');
  assert.equal(tom.score, 7, 'later non-null score is preserved over zero/null');
  assert.equal(tom.notes, null);

  const fate = rows.find((r) => r.malId === 2);
  assert.ok(fate);
  assert.equal(fate.title, 'Fate & Stay "Night"');
  assert.equal(fate.progress, 0, 'negative watched count clamps to 0');
  assert.equal(fate.score, 8);
  assert.equal(fate.status, 'completed');
  assert.equal(fate.notes, 'Great & fun');

  const zeroOnly = parseMalXml(
    '<anime><series_animedb_id>5</series_animedb_id><series_title>Z</series_title><my_score>0</my_score></anime>',
  );
  assert.equal(zeroOnly[0].score, null);
});

// ───────────────────────── stats / heatmap ─────────────────────────

test('computeTasteStats handles empty libraries and null runtimeMins', () => {
  const empty = computeTasteStats([], {});
  assert.equal(empty.totalTitles, 0);
  assert.equal(empty.totalEpisodes, 0);
  assert.equal(empty.watchMinutes, 0);
  assert.equal(empty.watchDays, 0);
  assert.equal(empty.meanScore, null);
  assert.deepEqual(empty.topGenres, []);
  assert.equal(empty.scoreDistribution.length, 11);
  assert.ok(empty.scoreDistribution.every((b) => b.count === 0));

  const media = makeMedia({ runtimeMins: null, genres: [] });
  const stats = computeTasteStats(
    [
      makeEntry({ progress: 12, score: 8, media }),
      makeEntry({ id: 'e2', mediaId: 'anilist:missing', progress: 4, score: null, status: 'completed' }),
    ],
    new Map([[media.id, media]]),
  );
  assert.equal(stats.totalTitles, 2);
  assert.equal(stats.totalEpisodes, 16);
  assert.equal(stats.watchMinutes, 0, 'null runtime and unknown media contribute 0 minutes, not NaN');
  assert.ok(Number.isFinite(stats.watchDays));
  assert.equal(stats.meanScore, 8);
  assert.equal(stats.completedTitles, 1);
  assert.equal(stats.watchingTitles, 1);
});

test('buildActivityHeatmap handles empty logs, same-day aggregation, and out-of-window logs', () => {
  const empty = buildActivityHeatmap([], { weeks: 4, endDate: '2026-12-12' });
  assert.equal(empty.weeks.length, 4);
  assert.equal(empty.totalEvents, 0);
  assert.equal(empty.activeDays, 0);
  assert.ok(empty.weeks.flat().every((d) => d.level === 0 && d.count === 0));

  const logs: Array<Pick<ActivityLog, 'loggedOn' | 'delta'>> = [
    { loggedOn: '2026-12-11', delta: 1 },
    { loggedOn: '2026-12-11', delta: 2 },
    { loggedOn: '2026-12-11T23:59:59Z', delta: 3 },
    { loggedOn: '2026-12-13', delta: 99 }, // after endDate
    { loggedOn: '2026-11-01', delta: 99 }, // before window start
    { loggedOn: '2020-01-01', delta: 99 },
  ];
  const map = buildActivityHeatmap(logs, { weeks: 4, endDate: '2026-12-12' });
  assert.equal(map.totalEvents, 3);
  assert.equal(map.totalEpisodes, 6);
  assert.equal(map.activeDays, 1);
  const day = map.weeks.flat().find((d) => d.date === '2026-12-11');
  assert.ok(day);
  assert.equal(day.count, 3);
  assert.equal(day.episodes, 6);
  assert.equal(day.level, 4);

  // Negative deltas never subtract from episodes.
  const neg = buildActivityHeatmap([{ loggedOn: '2026-12-12', delta: -3 }], { weeks: 1, endDate: '2026-12-12' });
  assert.equal(neg.totalEpisodes, 0);
  assert.equal(neg.totalEvents, 1);

  assert.throws(() => buildActivityHeatmap([], { weeks: 4, endDate: 'garbage' }));
});

// ───────────────────────── AniList client ─────────────────────────

test('getTrendingAndSeasonal returns empty arrays when AniList omits sections and maps accentColor', async () => {
  const fetchImpl = mockFetch(() => ({
    data: {
      trending: { media: [{ id: 5, coverImage: { large: 'l', color: '#abcdef' }, title: { romaji: 'R' } }] },
    },
  }));
  const res = await getTrendingAndSeasonal({ fetchImpl });
  assert.equal(res.trending[0].accentColor, '#abcdef');
  assert.deepEqual(res.seasonal, []);
  assert.deepEqual(res.topRated, []);

  await assert.rejects(() =>
    getTrendingAndSeasonal({
      fetchImpl: mockFetch(() => ({ errors: [{ message: 'Too Many Requests' }] })),
    }),
  );
});

test('getAnimeEpisodesAndRecommendations handles empty, cour-shifted, and absurdly large episode lists', async () => {
  const run = (media: Record<string, unknown>) =>
    getAnimeEpisodesAndRecommendations(77, {
      fetchImpl: mockFetch(() => ({ data: { Media: { duration: 24, recommendations: { nodes: [] }, ...media } } })),
    });

  // Null / missing everything.
  const none = await run({ episodes: null, streamingEpisodes: null });
  assert.deepEqual(none.episodes, []);
  assert.deepEqual(none.recommendations, []);

  const missing = await getAnimeEpisodesAndRecommendations(77, {
    fetchImpl: mockFetch(() => ({ data: { Media: null } })),
  });
  assert.deepEqual(missing, { episodes: [], recommendations: [] });

  // Cour-shifted titles keep their real numbers and never collide on id.
  const shifted = await run({
    episodes: 24,
    streamingEpisodes: [
      { title: 'Episode 13 - Return', thumbnail: 't13', url: 'u13' },
      { title: 'Episode 14 - Reunion', thumbnail: null, url: null },
    ],
  });
  const e13 = shifted.episodes.find((e) => e.episodeNumber === 13);
  assert.ok(e13);
  assert.equal(e13.title, 'Return');
  assert.equal(e13.thumbnailUrl, 't13');
  assert.equal(shifted.episodes.length, 24);
  const ids = new Set(shifted.episodes.map((e) => e.id));
  assert.equal(ids.size, shifted.episodes.length, 'episode ids must be unique');
  assert.equal(shifted.episodes.filter((e) => e.episodeNumber === 13).length, 1);

  // Unparseable titles fall back to positional numbering.
  const odd = await run({ episodes: 2, streamingEpisodes: [{ title: 'Special Recap' }, { title: '' }] });
  assert.equal(odd.episodes[0].title, 'Special Recap');
  assert.equal(odd.episodes[0].episodeNumber, 1);
  assert.equal(odd.episodes[1].title, 'Episode 2');

  // Synthesis is capped (One Piece-style counts must not explode memory).
  const huge = await run({ episodes: 5000, streamingEpisodes: [] });
  assert.equal(huge.episodes.length, 200);
  assert.equal(huge.episodes[199].episodeNumber, 200);

  // Negative / zero totals synthesize nothing.
  const neg = await run({ episodes: -5, streamingEpisodes: [] });
  assert.deepEqual(neg.episodes, []);
});

test('getAnimeDetailBundle combines detail, ani.zip episode screencaps/airDates, and degrades gracefully', async () => {
  const fetchMock = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('api.ani.zip')) {
      return new Response(
        JSON.stringify({
          episodes: {
            '1': {
              episodeNumber: 1,
              title: { en: "You Aren't E-Rank, Are You?" },
              airDate: '2025-01-05',
              image: 'https://artworks.thetvdb.com/ep1.jpg',
              summary: 'First S-Rank raid.',
            },
            '2': {
              episodeNumber: 2,
              title: { en: "I Suppose You Aren't Aware" },
              airDate: '2025-01-12',
              image: 'https://artworks.thetvdb.com/ep2.jpg',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        data: {
          Media: {
            id: 176496,
            title: { english: 'Solo Leveling Season 2' },
            coverImage: { extraLarge: 'https://img/cover.jpg', color: '#4393e4' },
            bannerImage: 'https://img/banner.jpg',
            episodes: 3,
            duration: 24,
            genres: ['Action'],
            seasonYear: 2025,
            averageScore: 87,
            format: 'TV',
            status: 'FINISHED',
            studios: { nodes: [{ name: 'A-1 Pictures' }] },
            streamingEpisodes: [],
            recommendations: { nodes: [] },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const bundle = await getAnimeDetailBundle(176496, { fetchImpl: fetchMock });
  assert.equal(bundle.media?.title, 'Solo Leveling Season 2');
  assert.equal(bundle.episodes.length, 3);
  assert.equal(bundle.episodes[0].thumbnailUrl, 'https://artworks.thetvdb.com/ep1.jpg');
  assert.equal(bundle.episodes[0].airDate, '2025-01-05');
  assert.equal(bundle.episodes[0].title, "You Aren't E-Rank, Are You?");
  assert.equal(bundle.episodes[2].thumbnailUrl, null, 'missing episode thumbnail must stay null');
  assert.equal(bundle.episodes[2].title, 'Episode 3');

  const noZipFetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('api.ani.zip')) throw new Error('network error');
    return fetchMock(input);
  }) as typeof fetch;
  const fallbackBundle = await getAnimeDetailBundle(176496, { fetchImpl: noZipFetch });
  assert.equal(fallbackBundle.episodes.length, 3);
  assert.equal(fallbackBundle.episodes[0].thumbnailUrl, null);

  // Cour-shifted streamingEpisodes returned newest-first (E14, E13 for 2-ep cour) must preserve E1/E2 order.
  const courMock = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('api.ani.zip')) {
      return new Response(
        JSON.stringify({ episodes: { '1': { episodeNumber: 1, airDate: '2025-01-05' }, '2': { episodeNumber: 2, airDate: '2025-01-12' } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        data: {
          Media: {
            id: 176496,
            title: { english: 'Cour 2' },
            episodes: 2,
            duration: 24,
            genres: ['Action'],
            streamingEpisodes: [
              { title: 'Episode 14 - Second', thumbnail: 'https://cr/14.jpg' },
              { title: 'Episode 13 - First', thumbnail: 'https://cr/13.jpg' },
            ],
            recommendations: { nodes: [] },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;
  const courBundle = await getAnimeDetailBundle(176496, { fetchImpl: courMock });
  assert.equal(courBundle.episodes.length, 2, 'must not duplicate into 4 episodes');
  assert.equal(courBundle.episodes[0].episodeNumber, 1);
  assert.equal(courBundle.episodes[0].title, 'First');
  assert.equal(courBundle.episodes[0].thumbnailUrl, 'https://cr/13.jpg');
  assert.equal(courBundle.episodes[0].airDate, '2025-01-05');
  assert.equal(courBundle.episodes[1].episodeNumber, 2);
  assert.equal(courBundle.episodes[1].title, 'Second');
  assert.equal(courBundle.episodes[1].airDate, '2025-01-12');
});
