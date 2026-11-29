import { RotateCcw, TriangleAlert } from 'lucide-react'
import { type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Seo from '../components/Seo'
import { CHANNELS, type Channel } from '../channels'
import { countdown, dayLabel, groupByLeague, kickoff, LEAGUES, statusOf, teamColors, useSports, watching, type SportsEvent } from '../sports'

const byViewers = (a: SportsEvent, b: SportsEvent) => b.viewers - a.viewers

// Neutral tile gradient — channels carry no team colours.
const channelColors = { '--c1': 'var(--surface-3)', '--c2': 'var(--surface-2)' } as CSSProperties

export function ChannelTile({ c }: { c: Channel }) {
  return (
    <Link to={`/sports/live/${c.slug}`} className="card match channel" style={channelColors}>
      <span className="match-art">
        {c.logo
          ? <img className="channel-logo" src={c.logo} alt="" loading="lazy" decoding="async" />
          : <span className="match-noart" aria-hidden="true">{c.group}</span>}
        <LiveBug />
      </span>
      <span className="match-meta">
        <span className="match-name">{c.name}</span>
        <span className="match-sub"><span>{c.group}</span><span>Ad-free</span></span>
      </span>
    </Link>
  )
}

export function LiveBug({ children = 'Live' }: { children?: string }) {
  return <span className="live-bug"><span className="live-dot" aria-hidden="true" />{children}</span>
}

export function MatchTile({ e, now }: { e: SportsEvent; now: number }) {
  const live = statusOf(e, now) === 'live'
  return (
    <Link to={`/sports/${e.id}`} className="card match" style={teamColors(e)}>
      <span className="match-art">
        {e.poster
          ? <img src={e.poster} alt="" loading="lazy" decoding="async" width={480} height={270} />
          : <span className="match-noart" aria-hidden="true">{e.league}</span>}
        {live && <LiveBug />}
      </span>
      <span className="match-meta">
        <span className="match-name">{e.name}</span>
        <span className="match-sub">
          <span>{e.channel ? `${e.league}, 24/7` : e.league}</span>
          {e.viewers > 0 && <span>{watching(e.viewers)}</span>}
        </span>
      </span>
    </Link>
  )
}

export function SportsError({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="empty" role="alert">
      <TriangleAlert size={40} aria-hidden="true" />
      <p>Couldn't load live sports.</p>
      <p>{error}. Check your connection, then try again.</p>
      <button className="btn btn-secondary" onClick={retry}><RotateCcw size={18} aria-hidden="true" /> Try again</button>
    </div>
  )
}

export default function Sports() {
  const { events, error, retry, now } = useSports()
  const [params, setParams] = useSearchParams()
  const league = LEAGUES.find((l) => l.id === params.get('league'))
  const shown = events?.filter((e) => !league || league.test(e)) ?? []
  const live = shown.filter((e) => statusOf(e, now) === 'live').sort(byViewers)
  const upcoming = shown.filter((e) => statusOf(e, now) === 'upcoming')
  const channels = shown.filter((e) => e.channel).sort(byViewers)

  const pick = (id?: string) => {
    const next = new URLSearchParams(params)
    if (!id || id === params.get('league')) next.delete('league')
    else next.set('league', id)
    setParams(next, { replace: true })
  }

  return (
    <div className="page sports">
      <Seo
        title="Live Sports"
        description="Watch live sports on Cucuflix: NBA, NFL, NHL, cricket, football and national team games, plus 24/7 sports channels."
        path="/sports"
        noindex
      />
      <h1 className="page-title">Sports</h1>
      <p className="page-sub">Live games and 24/7 sports channels. Pick a league to see only its games.</p>

      <div className="league-chips" role="group" aria-label="Filter by league">
        <button className="league-chip" aria-pressed={!league} onClick={() => pick()}>
          All {events && <span className="league-count">{events.length}</span>}
        </button>
        {LEAGUES.map((l) => {
          const list = events?.filter(l.test) ?? []
          const on = list.some((e) => statusOf(e, now) === 'live')
          return (
            <button key={l.id} className={list.length ? 'league-chip' : 'league-chip quiet'} aria-pressed={league?.id === l.id} onClick={() => pick(l.id)}>
              {on && <span className="live-dot" aria-hidden="true" />}
              {l.name}
              {list.length > 0 && <span className="league-count">{list.length}</span>}
              {on && <span className="sr-only">, live now</span>}
            </button>
          )
        })}
      </div>

      {!league && CHANNELS.length > 0 && (
        <section className="sports-block" aria-labelledby="ad-free">
          <div className="sports-head">
            <h2 id="ad-free">Ad-free channels</h2>
            <span className="muted">Native, no pop-ups</span>
          </div>
          <div className="grid match-grid channels">
            {CHANNELS.map((c) => <ChannelTile key={c.slug} c={c} />)}
          </div>
        </section>
      )}

      {error && !events && <SportsError error={error} retry={retry} />}

      {!events && !error && (
        <div className="sports-block" aria-busy="true">
          <div className="grid match-grid">
            {Array.from({ length: 4 }, (_, i) => <div key={i}><div className="match-skeleton skeleton" /><div className="skeleton-line" /></div>)}
          </div>
        </div>
      )}

      {events && shown.length === 0 && (
        <div className="empty">
          <p>No {league?.name ?? 'sports'} games right now.</p>
          <p>Games show up here a few hours before they start.</p>
          <button className="btn btn-secondary" onClick={() => pick()}>See all sports</button>
        </div>
      )}

      {live.length > 0 && (
        <section className="sports-block" aria-labelledby="on-now">
          <div className="sports-head">
            <h2 id="on-now">On now</h2>
            <LiveBug>{`${live.length} live`}</LiveBug>
          </div>
          <div className="grid match-grid">
            {live.map((e) => <MatchTile key={e.id} e={e} now={now} />)}
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="sports-block" aria-labelledby="coming-up">
          <div className="sports-head"><h2 id="coming-up">Coming up</h2></div>
          {groupByLeague(upcoming).map(([name, list]) => (
            <div key={name} className="fixture-group">
              <h3>{name}</h3>
              <ul className="fixtures">
                {list.map((e) => {
                  const day = dayLabel(e.start, now)
                  return (
                    <li key={e.id}>
                      <Link to={`/sports/${e.id}`} className="fixture" style={teamColors(e)}>
                        <span className="fixture-when">
                          {day && <span className="fixture-day">{day}</span>}
                          <time className="fixture-time" dateTime={new Date(e.start).toISOString()}>{kickoff(e.start)}</time>
                        </span>
                        <span className="fixture-name">{e.name}</span>
                        <span className="fixture-in">{countdown(e.start, now)}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </section>
      )}

      {channels.length > 0 && (
        <section className="sports-block" aria-labelledby="channels">
          <div className="sports-head"><h2 id="channels">24/7 channels</h2></div>
          <div className="grid match-grid channels">
            {channels.map((e) => <MatchTile key={e.id} e={e} now={now} />)}
          </div>
        </section>
      )}
    </div>
  )
}
