import { describe, expect, it } from 'vitest'
import { countdown, filterById, groupByLeague, parseStreams, SECTIONS, statusOf } from './sports'

const NOW = 1_795_980_000_000
const game = (id: number, name: string, tag: string, startsIn: number, extra = {}) => ({
  id, name, tag, source_tag: 'HD | Home', colors: ['#98002e', 'red;}'], starts_at: (NOW + startsIn) / 1000, always_live: 0,
  iframe: `https://embed.test/${id}`, substreams: [{ source_tag: 'SD | Home', iframe: `https://embed.test/${id}_540p` }], viewers: '1200', ...extra,
})

const catalog = {
  streams: [
    { category: 'Basketball', streams: [game(1, 'Heat vs. Cavaliers', 'NBA', -600_000), game(2, 'Lakers vs. Grizzlies', 'NBA', 3_600_000)] },
    { category: 'Football', streams: [game(3, 'England vs. Brazil', 'International Friendly', 7_200_000), game(4, 'Arsenal vs. Chelsea', 'Premier League', 60_000)] },
    { category: 'Cricket', streams: [{ ...game(5, 'Willow', '24/7 channel', 0), always_live: 1 }] },
    { category: 'Darts', streams: [game(6, 'Players Championship', 'Darts', 1_000)] },
    { category: '24/7 Streams', streams: [{ ...game(7, 'South Park', '24/7 channel', 0), always_live: 1 }] },
    { category: 'Ice Hockey', streams: [game(8, 'Evil', 'NHL', 0, { iframe: 'javascript:alert(1)', substreams: [] })] },
  ],
}

const events = parseStreams(catalog)
const ids = (l: string) => events.filter(filterById(l)!.test).map((e) => e.id)

describe('sports catalog', () => {
  it('drops non-sport categories and games without a safe https player', () => {
    expect(events.map((e) => e.id)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('keeps every source, labelled, and only real hex colours', () => {
    expect(events[0].sources).toEqual([{ label: 'HD Home', iframe: 'https://embed.test/1' }, { label: 'SD Home', iframe: 'https://embed.test/1_540p' }])
    expect(events[0].colors).toEqual(['#98002e'])
    expect(events[0].viewers).toBe(1200)
  })

  it('matches leagues by tag, sport or national-team competition', () => {
    expect(ids('nba')).toEqual([1, 2])
    expect(ids('cricket')).toEqual([5])
    expect(ids('national')).toEqual([3])
    expect(ids('premier-league')).toEqual([4])
  })

  it('files games under countries by domestic league or national team, and under sports by category', () => {
    expect(ids('england')).toEqual([3, 4])
    expect(ids('brazil')).toEqual([3])
    expect(ids('usa')).toEqual([1, 2])
    expect(ids('football')).toEqual([3, 4])
    expect(ids('darts')).toEqual([6])
  })

  it('gives every filter a unique id across sections', () => {
    const all = SECTIONS.flatMap((s) => s.filters.map((f) => f.id))
    expect(new Set(all).size).toBe(all.length)
  })

  it('tells live games, upcoming games and 24/7 channels apart', () => {
    expect(events.map((e) => statusOf(e, NOW))).toEqual(['live', 'upcoming', 'upcoming', 'upcoming', 'channel', 'upcoming'])
    expect(countdown(NOW + 2 * 3_600_000 + 600_000, NOW)).toBe('in 2h 10m')
    expect(countdown(NOW - 34 * 60_000, NOW)).toBe('started 34m ago')
  })

  it('groups upcoming games in chip order, unlisted leagues last', () => {
    const upcoming = events.filter((e) => statusOf(e, NOW) === 'upcoming')
    expect(groupByLeague(upcoming).map(([league]) => league)).toEqual(['NBA', 'Premier League', 'International Friendly', 'Darts'])
  })
})
