import { ChevronDown, Globe, Medal, RotateCcw, TriangleAlert, Trophy, Tv, X } from 'lucide-react'
import { type CSSProperties, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Seo from '../components/Seo'
import { onlineChannels, type Channel } from '../channels'
import { useAsync } from '../useAsync'
import { countdown, dayLabel, filterById, groupByLeague, kickoff, SECTIONS, statusOf, teamColors, useSports, watching, type SportsEvent } from '../sports'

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
        <span className="match-sub"><span>{c.group}</span></span>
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

// The four ways in. Each card opens a panel of picks beneath the row; a pick filters the games.
const CARDS = [
  { id: 'leagues', icon: Trophy, hint: 'NBA, NFL, EuroLeague…' },
  { id: 'countries', icon: Globe, hint: 'USA, England, Brazil…' },
  { id: 'sports', icon: Medal, hint: 'Football, basketball, tennis…' },
  { id: 'channels', icon: Tv, hint: 'Sports TV, 24/7' },
] as const

export default function Sports() {
  const { events, error, retry, now } = useSports()
  const { data: online = [] } = useAsync(onlineChannels, [])
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<string>()
  const filter = filterById(params.get('f'))
  const shown = events?.filter((e) => !filter || filter.test(e)) ?? []
  const live = shown.filter((e) => statusOf(e, now) === 'live').sort(byViewers)
  const upcoming = shown.filter((e) => statusOf(e, now) === 'upcoming')
  const channels = (events ?? []).filter((e) => e.channel).sort(byViewers)
  const filterChannels = filter ? shown.filter((e) => e.channel).sort(byViewers) : []

  const pick = (id?: string) => {
    const next = new URLSearchParams(params)
    if (id) next.set('f', id)
    else next.delete('f')
    setParams(next, { replace: true })
    setOpen(undefined)
  }
  const section = SECTIONS.find((s) => s.id === open)
  const stats = (test: (e: SportsEvent) => boolean) => {
    const list = events?.filter((e) => !e.channel && test(e)) ?? []
    return { count: list.length, live: list.some((e) => statusOf(e, now) === 'live') }
  }

  return (
    <div className="page sports">
      <Seo
        title="Live Sports"
        description="Watch live sports on Cucuflix: NBA, NFL, NHL, EuroLeague, football leagues from every major country, plus 24/7 sports channels."
        path="/sports"
        noindex
      />
      <h1 className="page-title">Sports</h1>

      <div className="sport-cards">
        {CARDS.map(({ id, icon: Icon, hint }) => {
          const sec = SECTIONS.find((s) => s.id === id)
          const { count, live: on } = sec ? stats((e) => sec.filters.some((f) => f.test(e))) : { count: online.length + channels.length, live: false }
          return (
            <button key={id} className="sport-card" aria-expanded={open === id} aria-controls="sport-panel" onClick={() => setOpen(open === id ? undefined : id)}>
              <Icon size={22} aria-hidden="true" />
              <span className="sport-card-name">{sec?.name ?? 'Channels'}</span>
              <span className="sport-card-hint">{hint}</span>
              <span className="sport-card-foot">
                {on && <span className="live-dot" aria-hidden="true" />}
                {count > 0 && <span>{count} {id === 'channels' ? 'on air' : 'games'}</span>}
                <ChevronDown size={16} className="sport-card-chev" aria-hidden="true" />
              </span>
            </button>
          )
        })}
      </div>

      {open && (
        <div id="sport-panel" className="sport-panel" role="region" aria-label={section?.name ?? 'Channels'}>
          {section ? (
            <div className="league-chips" role="group">
              {[...section.filters]
                .map((f) => ({ f, ...stats(f.test) }))
                .sort((a, b) => Number(b.count > 0) - Number(a.count > 0))
                .map(({ f, count, live: on }) => (
                  <button key={f.id} className={count ? 'league-chip' : 'league-chip quiet'} aria-pressed={filter?.id === f.id} onClick={() => pick(filter?.id === f.id ? undefined : f.id)}>
                    {on && <span className="live-dot" aria-hidden="true" />}
                    {f.name}
                    {count > 0 && <span className="league-count">{count}</span>}
                    {on && <span className="sr-only">, live now</span>}
                  </button>
                ))}
            </div>
          ) : (
            <div className="grid match-grid channels">
              {online.map((c) => <ChannelTile key={c.slug} c={c} />)}
              {channels.map((e) => <MatchTile key={e.id} e={e} now={now} />)}
              {!online.length && !channels.length && <p className="muted">No channels are on air right now.</p>}
            </div>
          )}
        </div>
      )}

      {filter && (
        <div className="sports-filter">
          <h2>{filter.name}</h2>
          <button className="btn btn-secondary" onClick={() => pick()}><X size={16} aria-hidden="true" /> All sports</button>
        </div>
      )}

      {error && !events && <SportsError error={error} retry={retry} />}

      {!events && !error && (
        <div className="sports-block" aria-busy="true">
          <div className="grid match-grid">
            {Array.from({ length: 4 }, (_, i) => <div key={i}><div className="match-skeleton skeleton" /><div className="skeleton-line" /></div>)}
          </div>
        </div>
      )}

      {events && (filter ? !live.length && !upcoming.length && !filterChannels.length : !live.length) && (
        <div className="empty">
          <p>{filter ? `No ${filter.name} games right now.` : 'Nothing live right now.'}</p>
          <p>Games show up here a few hours before they start. Open a card above to browse what's coming up.</p>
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

      {filter && upcoming.length > 0 && (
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

      {filterChannels.length > 0 && (
        <section className="sports-block" aria-labelledby="channels">
          <div className="sports-head"><h2 id="channels">24/7 channels</h2></div>
          <div className="grid match-grid channels">
            {filterChannels.map((e) => <MatchTile key={e.id} e={e} now={now} />)}
          </div>
        </section>
      )}
    </div>
  )
}
