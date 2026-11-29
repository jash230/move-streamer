export type MediaType = 'movie' | 'tv'

export interface Media {
  id: number
  media_type: MediaType
  title: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  vote_average: number
  popularity: number
  date: string
}

export interface Season {
  season_number: number
  name: string
  episode_count: number
}

export interface Details extends Media {
  genres: { id: number; name: string }[]
  runtime?: number
  seasons?: Season[]
  imdb_id?: string
  cast: CastMember[]
  // YouTube video key of the best trailer, if TMDB has one.
  trailer?: string
}

export interface CastMember {
  id: number
  name: string
  character: string
  profile_path: string | null
}

type Video = { key: string; site: string; type: string; official?: boolean }

// Official trailers first, then any trailer, then a teaser; YouTube only since that's what embeds.
export function pickTrailer(videos: Video[] = []) {
  const yt = videos.filter((v) => v.site === 'YouTube')
  return (
    yt.find((v) => v.type === 'Trailer' && v.official) ??
    yt.find((v) => v.type === 'Trailer') ??
    yt.find((v) => v.type === 'Teaser')
  )?.key
}

export interface Episode {
  episode_number: number
  name: string
  overview: string
  still_path: string | null
}

const RAW_KEY = import.meta.env.VITE_TMDB_API_KEY as string | undefined
const TMDB_KEY = RAW_KEY && RAW_KEY !== 'your_tmdb_v3_api_key' ? RAW_KEY : undefined

// Production builds use the server-side proxy, which holds the key.
export const hasApiKey = Boolean(TMDB_KEY) || import.meta.env.PROD

export const img = (path: string | null, size = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  // Production goes through /api/tmdb so the key stays server-side; local dev calls TMDB directly.
  const direct = Boolean(TMDB_KEY)
  const url = direct ? new URL(`https://api.themoviedb.org/3${path}`) : new URL('/api/tmdb', window.location.origin)
  const headers: HeadersInit = {}
  if (!direct) url.searchParams.set('path', path)
  // Long keys are v4 read-access tokens; short ones are v3 api keys.
  else if (TMDB_KEY!.length > 40) headers.Authorization = `Bearer ${TMDB_KEY}`
  else url.searchParams.set('api_key', TMDB_KEY!)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${res.statusText}`)
  return res.json()
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalize(raw: any, fallbackType?: MediaType): Media {
  const media_type: MediaType = raw.media_type ?? fallbackType ?? (raw.title ? 'movie' : 'tv')
  return {
    id: raw.id,
    media_type,
    title: raw.title ?? raw.name ?? 'Untitled',
    overview: raw.overview ?? '',
    poster_path: raw.poster_path ?? null,
    backdrop_path: raw.backdrop_path ?? null,
    vote_average: raw.vote_average ?? 0,
    popularity: raw.popularity ?? 0,
    date: raw.release_date ?? raw.first_air_date ?? '',
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Page = { results: any[] }

// News, reality, talk and soap shows are almost never carried by the players, and unreleased
// titles have nothing to play yet, so neither gets advertised.
const UNSTREAMABLE_GENRES = new Set([10763, 10764, 10766, 10767])
const FAMOUS_TV = { 'vote_count.gte': '1500', without_genres: [...UNSTREAMABLE_GENRES, 16].join(',') }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function streamable(raw: any) {
  const date: string = raw.release_date ?? raw.first_air_date ?? ''
  const genres: number[] = raw.genre_ids ?? []
  return date !== '' && date <= new Date().toISOString().slice(0, 10) && !genres.some((g) => UNSTREAMABLE_GENRES.has(g))
}

export const getList = async (path: string, type: MediaType) =>
  (await tmdb<Page>(path)).results.filter(streamable).map((r) => normalize(r, type))

export const getTrending = async () =>
  (await tmdb<Page>('/trending/all/week')).results
    .filter((r) => (r.media_type === 'movie' || r.media_type === 'tv') && streamable(r))
    .map((r) => normalize(r))

// Well-known shows only: enough votes to be famous, no daily/talk/news filler.
export const getFamousTv = async (sort: string) =>
  (await tmdb<Page>('/discover/tv', { ...FAMOUS_TV, sort_by: sort })).results.filter(streamable).map((r) => normalize(r, 'tv'))

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// How closely a title matches what was typed: exact, prefix, word prefix, substring, anything else.
function matchTier(title: string, query: string) {
  const t = fold(title)
  if (t === query) return 4
  if (t.startsWith(query)) return 3
  if (` ${t}`.includes(` ${query}`)) return 2
  if (t.includes(query)) return 1
  return 0
}

// TMDB only matches whole words ("dun" never finds Dune), so the best-known and trending
// titles are also prefix-matched locally to make suggestions useful mid-word.
const range = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1))
const POOL_SOURCES: [string, MediaType | undefined, Record<string, string>, number][] = [
  ['/trending/all/week', undefined, {}, 3],
  ['/movie/popular', 'movie', {}, 3],
  ['/tv/popular', 'tv', {}, 3],
  ['/discover/movie', 'movie', { sort_by: 'vote_count.desc' }, 10],
  ['/discover/tv', 'tv', { sort_by: 'vote_count.desc' }, 10],
]
const POOL_KEY = 'search-pool-v1'
const POOL_TTL = 24 * 60 * 60 * 1000
let pool: Promise<Media[]> | undefined

function loadPool(): Promise<Media[]> {
  try {
    const saved = JSON.parse(localStorage.getItem(POOL_KEY) ?? 'null') as { at: number; items: Media[] } | null
    if (saved && Date.now() - saved.at < POOL_TTL) return Promise.resolve(saved.items)
  } catch { /* storage unavailable; refetch */ }
  return Promise.allSettled(
    POOL_SOURCES.flatMap(([path, type, params, pages]) =>
      range(pages).map((page) =>
        tmdb<Page>(path, { ...params, page }).then(({ results }) =>
          results.filter((r) => type || r.media_type === 'movie' || r.media_type === 'tv').map((r) => ({ ...normalize(r, type), overview: '' })),
        ),
      ),
    ),
  ).then((pages) => {
    const items = pages.flatMap((p) => (p.status === 'fulfilled' ? p.value : []))
    try {
      if (pages.every((p) => p.status === 'fulfilled')) localStorage.setItem(POOL_KEY, JSON.stringify({ at: Date.now(), items }))
    } catch { /* quota or privacy mode */ }
    return items
  })
}

export const warmSearch = () => (pool ??= loadPool())

const searchCache = new Map<string, Promise<Media[]>>()

export function search(query: string) {
  const key = fold(query)
  let hit = searchCache.get(key)
  if (!hit) {
    const remote = tmdb<Page>('/search/multi', { query, include_adult: 'false' }).then(({ results }) =>
      results.filter((r) => r.media_type === 'movie' || r.media_type === 'tv').map((r) => normalize(r)),
    )
    const local = warmSearch().then((all) => all.filter((m) => matchTier(m.title, key) > 0))
    hit = Promise.all([remote, local]).then(([r, l]) => {
      const seen = new Set<string>()
      return [...l, ...r]
        .filter((m) => !seen.has(`${m.media_type}-${m.id}`) && seen.add(`${m.media_type}-${m.id}`))
        // Match quality first, but a famous title starting with the query beats an obscure exact match.
        .map((m) => ({ m, score: matchTier(m.title, key) + 1.2 * Math.log10(1 + m.popularity) }))
        .sort((a, b) => b.score - a.score)
        .map(({ m }) => m)
    })
    hit.catch(() => searchCache.delete(key))
    searchCache.set(key, hit)
  }
  return hit
}

export async function getDetails(type: MediaType, id: string): Promise<Details> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = await tmdb<any>(`/${type}/${id}`, { append_to_response: 'external_ids,credits,videos' })
  return {
    ...normalize(raw, type),
    genres: raw.genres ?? [],
    runtime: raw.runtime,
    seasons: raw.seasons?.filter((s: Season) => s.season_number > 0 && s.episode_count > 0),
    imdb_id: raw.imdb_id ?? raw.external_ids?.imdb_id ?? undefined,
    cast: (raw.credits?.cast ?? []).slice(0, 15).map((c: CastMember) => ({ id: c.id, name: c.name, character: c.character, profile_path: c.profile_path })),
    trailer: pickTrailer(raw.videos?.results),
  }
}

const trailers = new Map<string, Promise<string | undefined>>()
// Cached, so hovering a card twice or the hero coming round again doesn't refetch.
export const getTrailer = (type: MediaType, id: number | string) => {
  const k = `${type}-${id}`
  if (!trailers.has(k)) trailers.set(k, getDetails(type, String(id)).then((d) => d.trailer, () => undefined))
  return trailers.get(k)!
}

// TMDB's "people who watched this also watched", falling back to same-genre titles for niche ones.
export async function getSimilar(type: MediaType, id: string) {
  const pick = async (kind: string) => (await tmdb<Page>(`/${type}/${id}/${kind}`)).results.filter(streamable).map((r) => normalize(r, type))
  const recs = await pick('recommendations')
  return recs.length ? recs : pick('similar')
}

export const discover = async (type: MediaType, params: Record<string, string>) =>
  (await tmdb<Page>(`/discover/${type}`, params)).results.filter(streamable).map((r) => normalize(r, type))

export const getGenres = async (type: MediaType) =>
  (await tmdb<{ genres: { id: number; name: string }[] }>(`/genre/${type}/list`)).genres.filter((g) => !UNSTREAMABLE_GENRES.has(g.id))

// A random well-liked title, optionally narrowed by discover filters (genre, year).
export async function surprise(type: MediaType, filter: Record<string, string> = {}) {
  const params: Record<string, string> = { sort_by: 'popularity.desc', 'vote_average.gte': '7', 'vote_count.gte': '500', page: String(1 + Math.floor(Math.random() * 5)), ...filter }
  let found = await discover(type, params)
  // Small genres may not have five pages of hits.
  if (!found.length) found = await discover(type, { ...params, page: '1' })
  return found[Math.floor(Math.random() * found.length)] as Media | undefined
}

export interface LatestEpisode { season: number; episode: number; air_date: string }
const latest = new Map<string, Promise<LatestEpisode | undefined>>()

// The show's most recently aired episode, fetched once per page load: every show in your rows asks.
export function getLatestEpisode(id: string) {
  let hit = latest.get(id)
  if (!hit) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    hit = tmdb<any>(`/tv/${id}`).then((r) => {
      const ep = r.last_episode_to_air
      return ep?.air_date ? { season: ep.season_number, episode: ep.episode_number, air_date: ep.air_date } : undefined
    }).catch(() => { latest.delete(id); return undefined })
    latest.set(id, hit)
  }
  return hit
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
// Aired within the last seven days (TMDB air dates are plain YYYY-MM-DD, read as UTC midnight).
export const airedThisWeek = (airDate: string, now = Date.now()) => {
  const age = now - Date.parse(airDate)
  return age >= 0 && age < WEEK_MS
}

export const getEpisodes = async (id: string, season: number) =>
  (await tmdb<{ episodes: Episode[] }>(`/tv/${id}/season/${season}`)).episodes

// ISO 639-1 codes, as the players take them.
export interface Server {
  id: string
  name: string
}

// VidRock is the only source: it plays natively (see src/vidrock.ts + NativePlayer), no iframe.
// Kept as a one-item list so analytics labelling (serverLabel) and existing call sites keep working.
export const SERVERS: Server[] = [{ id: 'vidrock', name: 'VidRock' }]

export interface PlaybackTarget { id: string; season?: number; episode?: number }

export interface Playback { watched: number; duration: number; ended?: boolean }

const measured = (watched: unknown, duration: unknown): Playback | null =>
  typeof watched === 'number' && typeof duration === 'number' && duration > 60 ? { watched, duration } : null

// Embed players report playback through postMessage, each in its own shape:
// - VidSrc: { type: 'PLAYER_EVENT', data: { player_info: { tmdb, season, episode }, player_status: 'completed', player_progress, player_duration } }
// - VidRock / VidZee / VidLink: { type: 'MEDIA_DATA', data } with data an array or an id-keyed object of saved
//   titles, each with show_progress['s1e2'].progress (TV) or progress (movies) as { watched, duration }.
//   That's the player's whole watch history, so only the entry for the title and episode on screen counts.
// - frameXTV: { event: 'frameXTV:timeupdate', currentTime, duration } and { event: 'frameXTV:ended' }.
// - Others: { data: { event: 'ended' } } or { currentTime, duration }.
// Returns how far along the title on screen is (duration 0 while playing with no known length), or null
// when the message isn't about it.
export function playbackProgress(raw: unknown, want: PlaybackTarget): Playback | null {
  let d = raw
  if (typeof d === 'string') {
    try { d = JSON.parse(d) } catch { return null }
  }
  if (!d || typeof d !== 'object') return null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const m = d as any
  const tv = want.season !== undefined && want.episode !== undefined

  if (m.type === 'MEDIA_DATA') {
    const entries: unknown[] = Array.isArray(m.data) ? m.data : Object.values(m.data ?? {})
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const entry = entries.find((x: any) => String(x?.id) === want.id) as any
    const p = tv ? entry?.show_progress?.[`s${want.season}e${want.episode}`]?.progress : entry?.progress
    return measured(p?.watched, p?.duration)
  }

  const info = m.data?.player_info
  if (info && (String(info.tmdb) !== want.id || (tv && (Number(info.season) !== want.season || Number(info.episode) !== want.episode)))) return null
  const status = m.data?.player_status
  const reported = measured(m.data?.player_progress, m.data?.player_duration)
  if (status === 'completed' || status === 'ended') return { ...(reported ?? { watched: 0, duration: 0 }), ended: true }
  if (typeof status === 'string') return reported ?? { watched: 0, duration: 0 }

  const event = m.data?.event ?? m.event
  if (event === 'ended' || event === 'complete' || event === 'frameXTV:ended') return { watched: 0, duration: 0, ended: true }
  return measured(m.data?.currentTime ?? m.currentTime ?? m.timestamp, m.data?.duration ?? m.duration)
}

// The seconds left in the title on screen (0 once it ended, Infinity while playing with no known
// length), or null when the message isn't about it.
export function playbackLeft(raw: unknown, want: PlaybackTarget): number | null {
  const p = playbackProgress(raw, want)
  if (!p) return null
  if (p.ended) return 0
  return p.duration > 0 ? Math.max(0, p.duration - p.watched) : Infinity
}

const baseDomain = (host: string) => host.split('.').slice(-2).join('.')
export const sameSite = (origin: string, url: string) => {
  try {
    return baseDomain(new URL(origin).hostname) === baseDomain(new URL(url).hostname)
  } catch {
    return false
  }
}
