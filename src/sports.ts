import { type CSSProperties, useCallback, useEffect, useState } from 'react'

// Live sports listings from ppv.st's JSON catalog (Streamed shut down in Oct 2026; this was the one
// working catalog left). The browser reads it directly: it sends `Access-Control-Allow-Origin: *`.
// Players are third-party iframes; they refuse to run sandboxed, so their own ads come with them.
const API = 'https://api.ppv.st/api/streams'
// Cartoon marathons and comedy PPVs share the catalog; they aren't sports.
const SKIP = new Set(['24/7 Streams', 'Miscellaneous'])
const HEX = /^#[0-9a-f]{3,8}$/i

export interface SportsSource { label: string; iframe: string }

export interface SportsEvent {
  id: number
  name: string
  // The league ("NBA", "Premier League"), or the sport for 24/7 channels.
  league: string
  category: string
  // Kickoff in ms; 0 for 24/7 channels.
  start: number
  channel: boolean
  poster?: string
  colors: string[]
  viewers: number
  sources: SportsSource[]
}

type Raw = {
  id: number
  name: string
  tag?: string
  source_tag?: string
  poster?: string
  colors?: string[]
  starts_at: number
  always_live: number | boolean
  iframe: string
  substreams?: { source_tag?: string; iframe: string }[]
  viewers?: string | number
}

// Everything from the catalog lands in an <iframe src> or <img src>, so only https URLs pass
// (a javascript: iframe would run on our origin).
const https = (u: unknown) => {
  try { return typeof u === 'string' && new URL(u).protocol === 'https:' ? u : undefined } catch { return undefined }
}

export function parseStreams(data: unknown): SportsEvent[] {
  const cats = (data as { streams?: { category: string; streams: Raw[] }[] })?.streams
  if (!Array.isArray(cats)) throw new Error('Unexpected sports listings')
  return cats.flatMap(({ category, streams }) => SKIP.has(category) || !Array.isArray(streams) ? [] : streams.flatMap((s) => {
    const sources: SportsSource[] = []
    for (const v of [s, ...(s.substreams ?? [])]) {
      const iframe = https(v.iframe)
      if (iframe && !sources.some((x) => x.iframe === iframe)) sources.push({ label: (v.source_tag || `Source ${sources.length + 1}`).replace(' | ', ' '), iframe })
    }
    if (!sources.length || typeof s.name !== 'string') return []
    const channel = Boolean(s.always_live)
    return [{
      id: Number(s.id),
      name: s.name,
      league: channel || !s.tag ? category : s.tag,
      category,
      start: channel ? 0 : s.starts_at * 1000,
      channel,
      poster: https(s.poster),
      colors: (s.colors ?? []).filter((c) => HEX.test(c)).slice(0, 2),
      viewers: Number(s.viewers) || 0,
      sources,
    }]
  }))
}

// One fetch serves both the list and the match page when you go from one to the other.
let cache: { at: number; p: Promise<SportsEvent[]> } | undefined
export function getSportsEvents(maxAge = 60_000) {
  if (!cache || Date.now() - cache.at > maxAge) {
    const p = fetch(API).then((r) => {
      if (!r.ok) throw new Error(`Sports listings failed (${r.status})`)
      return r.json()
    }).then(parseStreams)
    p.catch(() => { if (cache?.p === p) cache = undefined })
    cache = { at: Date.now(), p }
  }
  return cache.p
}

// ppv drops a game once it ends, so anything that has started is still on.
export const statusOf = (e: SportsEvent, now: number) => e.channel ? 'channel' : e.start <= now ? 'live' : 'upcoming'

type Match = Pick<SportsEvent, 'name' | 'league' | 'category'>
const tag = (re: RegExp) => (e: Match) => re.test(e.league)
// shortcut: national teams are guessed from the competition name, so a game in a tournament not listed
// here (or one the catalog files under a generic tag) shows only under All; add names as they appear.
const NATIONAL = /world cup|euro 20\d\d|uefa euro|nations league|copa am[eé]rica|afcon|africa cup of nations|asian cup|gold cup|international|friendl|\bodi\b|\bt20i\b|\btest\b|six nations|rugby championship/i

export interface SportsFilter { id: string; name: string; test: (e: Match) => boolean }

// Leagues and competitions, most watched first, leading with the ones asked for by name.
export const LEAGUES: SportsFilter[] = [
  { id: 'nba', name: 'NBA', test: tag(/^nba\b/i) },
  { id: 'nfl', name: 'NFL', test: tag(/^nfl\b/i) },
  { id: 'nhl', name: 'NHL', test: tag(/^nhl\b/i) },
  { id: 'euroleague', name: 'EuroLeague', test: (e) => /euro ?league/i.test(`${e.league} ${e.name}`) && !/uefa|europa/i.test(e.league) },
  { id: 'premier-league', name: 'Premier League', test: tag(/^(english )?premier league$|^epl$/i) },
  { id: 'champions-league', name: 'Champions League', test: tag(/^(uefa )?champions league$|^ucl$/i) },
  { id: 'national', name: 'National teams', test: (e) => NATIONAL.test(e.league) && !/club/i.test(e.league) },
  { id: 'laliga', name: 'LaLiga', test: tag(/^la ?liga$/i) },
  { id: 'serie-a', name: 'Serie A', test: tag(/^serie a$/i) },
  { id: 'bundesliga', name: 'Bundesliga', test: tag(/^bundesliga$/i) },
  { id: 'ligue-1', name: 'Ligue 1', test: tag(/^ligue 1$/i) },
  { id: 'europa-league', name: 'Europa League', test: tag(/^(uefa )?europa league$/i) },
  { id: 'eredivisie', name: 'Eredivisie', test: tag(/^eredivisie$/i) },
  { id: 'mls', name: 'MLS', test: tag(/^mls\b|major league soccer/i) },
  { id: 'mlb', name: 'MLB', test: tag(/^mlb\b/i) },
  { id: 'college-football', name: 'College football', test: tag(/college football|ncaaf/i) },
  { id: 'college-basketball', name: 'College basketball', test: tag(/college basketball|ncaab|march madness/i) },
  { id: 'f1', name: 'Formula 1', test: tag(/^(formula 1|f1)$/i) },
  { id: 'ufc', name: 'UFC', test: (e) => /\bufc\b/i.test(`${e.league} ${e.name}`) },
  { id: 'wwe', name: 'WWE', test: (e) => /\bwwe\b/i.test(`${e.league} ${e.name}`) },
]

// A country holds its domestic leagues and cups, plus its national team's games (matched by name).
// shortcut: league names are the ones ppv uses or is likely to; add a name when a game lands under All only.
const country = (id: string, name: string, leagues: RegExp, team: RegExp): SportsFilter => ({
  id, name, test: (e) => leagues.test(e.league) || (NATIONAL.test(e.league) && team.test(e.name)),
})
export const COUNTRIES: SportsFilter[] = [
  country('usa', 'USA', /^(nba|nfl|nhl|mlb|mls|wnba|nwsl)\b|college|ncaa|major league soccer|us open cup/i, /\b(usa|united states|usmnt|uswnt)\b/i),
  country('england', 'England', /^(english )?premier league$|^epl$|^(efl )?championship$|fa cup|carabao|efl|league (one|two)/i, /\bengland\b/i),
  country('spain', 'Spain', /^la ?liga|copa del rey|segunda|liga acb/i, /\bspain\b/i),
  country('italy', 'Italy', /^serie [ab]$|coppa italia|lega basket/i, /\bitaly\b/i),
  country('germany', 'Germany', /bundesliga|dfb.?pokal/i, /\bgermany\b/i),
  country('france', 'France', /^ligue [12]$|coupe de france/i, /\bfrance\b/i),
  country('brazil', 'Brazil', /brasileir|brazil|paulista|carioca/i, /\bbrazil\b/i),
  country('argentina', 'Argentina', /liga profesional|argentin|copa de la liga/i, /\bargentina\b/i),
  country('portugal', 'Portugal', /primeira liga|liga portugal|ta[cç]a de portugal/i, /\bportugal\b/i),
  country('netherlands', 'Netherlands', /eredivisie|knvb/i, /\b(netherlands|holland)\b/i),
  country('scotland', 'Scotland', /scottish|spfl/i, /\bscotland\b/i),
  country('mexico', 'Mexico', /liga mx|mexic/i, /\bmexico\b/i),
  country('turkey', 'Turkey', /s[uü]per lig|turk/i, /\b(turkey|t[uü]rkiye)\b/i),
  country('israel', 'Israel', /israel|ligat|winner league/i, /\bisrael\b/i),
  country('greece', 'Greece', /greek|super league greece/i, /\bgreece\b/i),
  country('belgium', 'Belgium', /belgian|jupiler|pro league/i, /\bbelgium\b/i),
  country('saudi-arabia', 'Saudi Arabia', /saudi|roshn/i, /\bsaudi\b/i),
  country('canada', 'Canada', /^cfl\b|canadian/i, /\bcanada\b/i),
  country('australia', 'Australia', /^afl\b|^nrl\b|a-league|nbl|australian/i, /\baustralia\b/i),
  country('japan', 'Japan', /j1|j\.?league|npb|b\.?league/i, /\bjapan\b/i),
  country('india', 'India', /\bipl\b|indian|isl\b|pro kabaddi/i, /\bindia\b/i),
]

const sport = (id: string, name: string, re: RegExp): SportsFilter => ({ id, name, test: (e) => re.test(e.category) })
export const SPORTS: SportsFilter[] = [
  sport('football', 'Football', /^(football|soccer)$/i),
  sport('basketball', 'Basketball', /basketball/i),
  sport('american-football', 'American football', /american football/i),
  sport('ice-hockey', 'Ice hockey', /hockey/i),
  sport('baseball', 'Baseball', /baseball/i),
  sport('cricket', 'Cricket', /cricket/i),
  sport('tennis', 'Tennis', /tennis/i),
  sport('fighting', 'Fighting', /boxing|mma|ufc|fight|combat|kickbox/i),
  sport('motorsport', 'Motorsport', /motor|racing|formula|nascar|f1/i),
  sport('rugby', 'Rugby', /rugby/i),
  sport('wrestling', 'Wrestling', /wrestl/i),
  sport('golf', 'Golf', /golf/i),
  sport('aussie-rules', 'Aussie rules', /australian football/i),
  sport('darts', 'Darts', /darts/i),
]

export const SECTIONS = [
  { id: 'leagues', name: 'Leagues', filters: LEAGUES },
  { id: 'countries', name: 'Countries', filters: COUNTRIES },
  { id: 'sports', name: 'Sports', filters: SPORTS },
] as const

export const filterById = (id: string | null) => SECTIONS.flatMap((s) => s.filters).find((f) => f.id === id)

const rank = (e: Match) => {
  const i = LEAGUES.findIndex((l) => l.test(e))
  return i === -1 ? LEAGUES.length : i
}

// Upcoming games under their league heading: chip order first, the rest A–Z, each by kickoff.
export function groupByLeague(events: SportsEvent[]) {
  const groups = new Map<string, SportsEvent[]>()
  for (const e of [...events].sort((a, b) => a.start - b.start)) groups.set(e.league, [...(groups.get(e.league) ?? []), e])
  return [...groups].sort(([a, [x]], [b, [y]]) => rank(x) - rank(y) || a.localeCompare(b))
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

export const kickoff = (start: number) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(start)

// '' for today, then "Tomorrow", then "Sun 30".
export function dayLabel(start: number, now: number) {
  const d = new Date(start)
  if (sameDay(d, new Date(now))) return ''
  if (sameDay(d, new Date(now + 86_400_000))) return 'Tomorrow'
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' }).format(d)
}

const span = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000))
  if (m < 60) return `${m}m`
  if (m < 48 * 60) return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`
  return `${Math.round(m / 1440)}d`
}

export const countdown = (start: number, now: number) => start > now ? `in ${span(start - now)}` : `started ${span(now - start)} ago`

export const watching = (n: number) => `${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)} watching`

// The catalog, refetched every 5 min without blanking the page, and a clock that ticks every 30s
// so countdowns and live status stay current.
export function useSports() {
  const [events, setEvents] = useState<SportsEvent[]>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let alive = true
    const load = () => getSportsEvents()
      .then((e) => { if (alive) { setEvents(e); setError(undefined) } })
      .catch((e: Error) => alive && setError(e.message))
    load()
    const refetch = setInterval(load, 300_000)
    return () => { alive = false; clearInterval(refetch) }
  }, [attempt])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  const retry = useCallback(() => { setError(undefined); setAttempt((n) => n + 1) }, [])
  return { events, error, retry, now }
}

// Team colours from the catalog, split like a jersey; purely decorative.
export const teamColors = (e: SportsEvent) => ({
  '--c1': e.colors[0] ?? 'var(--surface-3)',
  '--c2': e.colors[1] ?? e.colors[0] ?? 'var(--surface-3)',
}) as CSSProperties
