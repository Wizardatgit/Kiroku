import type {
  ActivityLog,
  Collection,
  EpisodeItem,
  MediaItem,
  Profile,
  TrackerEntry,
} from '@kiroku/shared';

import { DEMO_ANCHOR_ISO, DEMO_ANCHOR_MS } from './status';

export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

export const DEMO_PALETTES: Record<string, [string, string, string, string]> = {
  'anilist:176496': ['#0F1326', '#231E5C', '#3B6EF5', '#A78BFA'],
  'anilist:154587': ['#162244', '#2D3B78', '#4865B5', '#8FA8FF'],
  'anilist:161645': ['#1E1218', '#4A1D2D', '#9D2B4C', '#FBBF24'],
  'anilist:171018': ['#210B1E', '#5B144A', '#DB2777', '#38BDF8'],
  'anilist:174788': ['#111A21', '#203A4A', '#3B82F6', '#FDE68A'],
  'anilist:9253': ['#121821', '#273244', '#4F46E5', '#34D399'],
  'anilist:153288': ['#0E1B1E', '#19383E', '#10B981', '#A7F3D0'],
};

export function getPaletteForMedia(mediaId: string): [string, string, string, string] {
  if (DEMO_PALETTES[mediaId]) return DEMO_PALETTES[mediaId];
  let hash = 0;
  for (let i = 0; i < mediaId.length; i += 1) {
    hash = (hash * 31 + mediaId.charCodeAt(i)) >>> 0;
  }
  const presets: Array<[string, string, string, string]> = [
    ['#0F172A', '#1E293B', '#3B6EF5', '#7AA2FF'],
    ['#1A1025', '#3B1E54', '#7C3AED', '#C4B5FD'],
    ['#0E1F1D', '#16423C', '#10B981', '#6EE7B7'],
    ['#21140E', '#4A2511', '#D97706', '#FCD34D'],
  ];
  return presets[hash % presets.length];
}

function futureIso(hoursFromAnchor: number): string {
  return new Date(DEMO_ANCHOR_MS + hoursFromAnchor * 3_600_000).toISOString();
}

export const DEMO_MEDIA_ITEMS: MediaItem[] = [
  {
    id: 'anilist:176496',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Solo Leveling Season 2: Arise from the Shadow',
    synopsis:
      'Jinwoo steps into S-Rank gates as shadows gather under his command, racing against the Demon Castle clock while uncovering the true architect of the System.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx176496-9BDMjAZGEbq4.png',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/176496-5oY4k2NRqlYs.jpg',
    accentColor: '#e45093',
    totalUnits: 13,
    runtimeMins: 24,
    genres: ['Action', 'Adventure', 'Fantasy'],
    releaseYear: 2025,
    nextAiringAt: futureIso(54),
    nextAiringEp: 10,
    externalScore: 8.7,
    format: 'TV',
    airingStatus: 'RELEASING',
    studiosOrNetworks: ['A-1 Pictures'],
    seasons: [
      {
        seasonNumber: 1,
        name: 'Season 1',
        episodeCount: 12,
        airDate: '2024-01-07',
        posterUrl: null,
        overview: 'E-Rank hunter Sung Jinwoo awakens as a Player of the System.',
      },
      {
        seasonNumber: 2,
        name: 'Season 2: Arise from the Shadow',
        episodeCount: 13,
        airDate: '2025-01-05',
        posterUrl: null,
        overview: 'Jinwoo commands the Shadow Army into Jeju Island and Demon Castle.',
      },
    ],
  },
  {
    id: 'anilist:154587',
    source: 'anilist',
    mediaType: 'anime',
    title: "Frieren: Beyond Journey's End",
    synopsis:
      'After a ten-year quest to defeat the Demon King, an elven mage sets out on a quiet second journey to understand the fleeting lives of her human companions.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg',
    accentColor: '#bbf1a1',
    totalUnits: 28,
    runtimeMins: 24,
    genres: ['Adventure', 'Drama', 'Fantasy'],
    releaseYear: 2023,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 9.2,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['MADHOUSE'],
    seasons: [
      {
        seasonNumber: 1,
        name: 'Season 1',
        episodeCount: 28,
        airDate: '2023-09-29',
        posterUrl: null,
        overview: 'Frieren journeys north toward Aureole with Fern and Stark.',
      },
    ],
  },
  {
    id: 'anilist:161645',
    source: 'anilist',
    mediaType: 'anime',
    title: 'The Apothecary Diaries',
    synopsis:
      'Maomao unravels court poisons and palace secrets with dry wit and botanical precision inside the imperial rear palace.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx161645-QLbzHXiYRgV2.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/161645-oqzTZYIvviWI.jpg',
    accentColor: '#f1865d',
    totalUnits: 24,
    runtimeMins: 24,
    genres: ['Drama', 'Mystery'],
    releaseYear: 2023,
    nextAiringAt: futureIso(19),
    nextAiringEp: 20,
    externalScore: 8.9,
    format: 'TV',
    airingStatus: 'RELEASING',
    studiosOrNetworks: ['OLM', 'TOHO animation STUDIO'],
    seasons: [
      {
        seasonNumber: 1,
        name: 'Season 1',
        episodeCount: 24,
        airDate: '2023-10-22',
        posterUrl: null,
        overview: 'Herbalist Maomao solves medical mysteries inside the inner court.',
      },
    ],
  },
  {
    id: 'anilist:171018',
    source: 'anilist',
    mediaType: 'anime',
    title: 'DAN DA DAN',
    synopsis:
      'Ghosts, aliens, and breakneck kinetic animation collide when Momo and Okarun test each other’s paranormal beliefs.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/171018-SpwPNAduszXl.jpg',
    accentColor: '#e47850',
    totalUnits: 12,
    runtimeMins: 24,
    genres: ['Action', 'Comedy', 'Sci-Fi', 'Supernatural'],
    releaseYear: 2024,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 8.5,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['Science SARU'],
  },
  {
    id: 'anilist:174788',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Look Back',
    synopsis:
      'Two young manga artists share desks, sketchbooks, and a fierce creative bond across the passing seasons.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx174788-9LsUnn0oEppv.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/174788-0ZM9g7npJH8X.jpg',
    accentColor: '#e4bb50',
    totalUnits: 1,
    runtimeMins: 58,
    genres: ['Drama', 'Slice of Life'],
    releaseYear: 2024,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 8.7,
    format: 'MOVIE',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['Studio Durian'],
  },
  {
    id: 'anilist:9253',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Steins;Gate',
    synopsis:
      'A self-proclaimed mad scientist accidentally invents a microwave capable of sending text messages into the past.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx9253-tIUXF2gfU8Sg.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/n9253-JIhmKgBKsWUN.jpg',
    accentColor: '#ffd6ae',
    totalUnits: 24,
    runtimeMins: 24,
    genres: ['Drama', 'Sci-Fi', 'Thriller'],
    releaseYear: 2011,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 9.0,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['White Fox'],
  },
  {
    id: 'anilist:153288',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Kaiju No. 8',
    synopsis:
      'Kafka Hibino fights alongside the Japan Anti-Kaiju Defense Force while concealing his own kaiju transformation.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx153288-25FBfFJzEQ5O.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/153288-JNsWuMPMAuJL.jpg',
    accentColor: '#f1e4ae',
    totalUnits: 12,
    runtimeMins: 24,
    genres: ['Action', 'Sci-Fi'],
    releaseYear: 2024,
    nextAiringAt: futureIso(92),
    nextAiringEp: 8,
    externalScore: 8.2,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['Production I.G'],
  },
];

export const DEMO_EPISODE_NAMES: Record<string, string[]> = {
  'anilist:176496': [
    "You Aren't E-Rank, Are You?",
    "I Suppose You Aren't Aware",
    'Still a Long Way to Go',
    'I Need to Stop Faking',
    "This Is What We're Trained For",
    "Don't Look Down on My Guys",
    'The 10th S-Rank Hunter',
    'Looking Up Was Tiring Me Out',
    'It Was All Worth It',
    'We Need a Hero',
    "It's Going to Get Even More Intense",
    'Are You the King of Humans',
    'On to the Next Target',
  ],
  'anilist:154587': [
    "The Journey's End",
    "It Didn't Have to Be Magic...",
    'Killing Magic',
    'The Land Where Souls Rest',
    'Phantoms of the Dead',
    'The Hero of the Village',
    'Like a Fairy Tale',
    'Frieren the Slayer',
    'Aura the Guillotine',
    'A Powerful Mage',
    'Winter in the Northern Lands',
    'A Real Hero',
  ],
  'anilist:161645': [
    'Maomao',
    'Chilly Concubine',
    'The Unsettling Spirit',
    'The Threat',
    'Covert Operations',
    'The Garden Party',
    'Homecoming',
    'Wheat Stalks',
  ],
};

export function buildFallbackEpisodes(media: MediaItem, seasonNumber: number = 1): EpisodeItem[] {
  const season = media.seasons?.find((s) => s.seasonNumber === seasonNumber);
  const count = Math.min(28, season?.episodeCount ?? media.totalUnits ?? 12);
  const names = DEMO_EPISODE_NAMES[media.id] ?? [];
  return Array.from({ length: count }, (_, idx) => {
    const ep = idx + 1;
    return {
      id: `${media.id}:s${seasonNumber}e${ep}`,
      seasonNumber,
      episodeNumber: ep,
      title: names[idx] ?? `Episode ${ep}`,
      synopsis: `Episode ${ep} of ${media.title}.`,
      thumbnailUrl: media.backdropUrl ?? media.posterUrl,
      airDate: media.releaseYear
        ? `${media.releaseYear}-${String((idx % 11) + 1).padStart(2, '0')}-${String(10 + (idx % 18)).padStart(2, '0')}`
        : null,
      runtimeMins: media.runtimeMins ?? 24,
    };
  });
}

const nowIso = DEMO_ANCHOR_ISO;

export const DEMO_PROFILE: Profile = {
  id: DEMO_USER_ID,
  username: 'esh',
  displayName: 'Esh',
  bio: 'Anime Chronicle · Seasonal & All-Time Favorites',
  avatarUrl: null,
  bannerUrl: null,
  isPublic: true,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: nowIso,
};

const SEED_ENTRY_SPECS: Array<{
  mediaId: string;
  status: TrackerEntry['status'];
  progress: number;
  score: number | null;
  isFavorite: boolean;
  notes: string | null;
}> = [
  { mediaId: 'anilist:176496', status: 'watching', progress: 9, score: 8.6, isFavorite: false, notes: 'Episode 9 animation went crazy.' },
  { mediaId: 'anilist:154587', status: 'completed', progress: 28, score: 9.5, isFavorite: true, notes: 'Unmatched pacing and melancholy.' },
  { mediaId: 'anilist:161645', status: 'watching', progress: 19, score: 9.0, isFavorite: false, notes: null },
  { mediaId: 'anilist:171018', status: 'completed', progress: 12, score: 8.8, isFavorite: false, notes: null },
  { mediaId: 'anilist:174788', status: 'plan', progress: 0, score: null, isFavorite: false, notes: null },
  { mediaId: 'anilist:9253', status: 'completed', progress: 24, score: 10.0, isFavorite: true, notes: 'All-time favorite.' },
  { mediaId: 'anilist:153288', status: 'paused', progress: 2, score: 7.4, isFavorite: false, notes: 'Picking back up after cour finishes.' },
];

export const DEMO_MEDIA_MAP: Record<string, MediaItem> = Object.fromEntries(
  DEMO_MEDIA_ITEMS.map((m) => [m.id, m]),
);

export const DEMO_ENTRIES: TrackerEntry[] = SEED_ENTRY_SPECS.map((spec, idx) => ({
  id: `demo-entry-${idx + 1}`,
  userId: DEMO_USER_ID,
  mediaId: spec.mediaId,
  status: spec.status,
  progress: spec.progress,
  score: spec.score,
  isFavorite: spec.isFavorite,
  notes: spec.notes,
  updatedAt: new Date(DEMO_ANCHOR_MS - idx * 3_600_000 * 6).toISOString(),
  media: DEMO_MEDIA_MAP[spec.mediaId],
}));

export function buildSeedActivityLogs(): ActivityLog[] {
  const logs: ActivityLog[] = [];
  for (let i = 0; i < 180; i += 1) {
    if ((i * 7 + 3) % 5 !== 0 && i % 4 !== 0) continue;
    const d = new Date(DEMO_ANCHOR_MS - i * 86_400_000 * 2);
    const dayStr = d.toISOString().slice(0, 10);
    const media = DEMO_MEDIA_ITEMS[i % DEMO_MEDIA_ITEMS.length];
    const delta = (i % 4) + 1;
    logs.push({
      id: `demo-log-${i}`,
      userId: DEMO_USER_ID,
      mediaId: media.id,
      delta,
      newProgress: delta,
      loggedOn: dayStr,
      createdAt: d.toISOString(),
    });
  }
  return logs;
}

export const DEMO_COLLECTIONS: Collection[] = [
  {
    id: 'demo-col-1',
    userId: DEMO_USER_ID,
    title: 'Kinetic Sci-Fi & Thrillers',
    description: 'Time loops, paranormal chaos, and high-stakes action',
    sortOrder: 0,
    createdAt: '2025-02-01T00:00:00.000Z',
    updatedAt: '2025-02-01T00:00:00.000Z',
    items: [
      { id: 'ci-1', collectionId: 'demo-col-1', entryId: 'demo-entry-6', position: 0, addedAt: nowIso, entry: DEMO_ENTRIES[5] },
      { id: 'ci-2', collectionId: 'demo-col-1', entryId: 'demo-entry-4', position: 1, addedAt: nowIso, entry: DEMO_ENTRIES[3] },
      { id: 'ci-3', collectionId: 'demo-col-1', entryId: 'demo-entry-7', position: 2, addedAt: nowIso, entry: DEMO_ENTRIES[6] },
    ],
  },
  {
    id: 'demo-col-2',
    userId: DEMO_USER_ID,
    title: 'Quiet Masterpieces',
    description: 'Reflective character studies and lyrical animation',
    sortOrder: 1,
    createdAt: '2025-02-10T00:00:00.000Z',
    updatedAt: '2025-02-10T00:00:00.000Z',
    items: [
      { id: 'ci-4', collectionId: 'demo-col-2', entryId: 'demo-entry-2', position: 0, addedAt: nowIso, entry: DEMO_ENTRIES[1] },
      { id: 'ci-5', collectionId: 'demo-col-2', entryId: 'demo-entry-3', position: 1, addedAt: nowIso, entry: DEMO_ENTRIES[2] },
      { id: 'ci-6', collectionId: 'demo-col-2', entryId: 'demo-entry-5', position: 2, addedAt: nowIso, entry: DEMO_ENTRIES[4] },
    ],
  },
];
