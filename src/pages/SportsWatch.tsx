import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Seo from '../components/Seo'
import { countdown, dayLabel, kickoff, statusOf, teamColors, useSports } from '../sports'
import { LiveBug, MatchTile, SportsError } from './Sports'

export default function SportsWatch() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { events, error, retry, now } = useSports()
  // The picked source belongs to one game; opening another starts at its first source.
  const [pick, setPick] = useState({ id, source: 0 })
  const source = pick.id === id ? pick.source : 0
  // Opened from a shared link there's no Sports page behind it to go back to.
  const back = () => (window.history.state?.idx ? navigate(-1) : navigate('/sports'))

  if (error && !events) return <div className="page"><SportsError error={error} retry={retry} /></div>
  if (!events) {
    return (
      <div className="watch">
        <div className="player skeleton" aria-busy="true" />
        <div className="skeleton-line wide" />
        <div className="skeleton-line" />
      </div>
    )
  }

  const e = events.find((x) => String(x.id) === id)
  if (!e) {
    return (
      <div className="page empty">
        <Seo title="Game not found" noindex />
        <p>This game has ended or was removed.</p>
        <p>Games that are on now are listed on the Sports page.</p>
        <Link to="/sports" className="btn btn-primary">See live sports</Link>
      </div>
    )
  }

  const status = statusOf(e, now)
  const stream = e.sources[source] ?? e.sources[0]
  const others = events.filter((x) => x.id !== e.id && statusOf(x, now) === 'live').sort((a, b) => b.viewers - a.viewers).slice(0, 8)
  const day = dayLabel(e.start, now)

  return (
    <div className="watch">
      <Seo title={`${e.name} live`} noindex />
      <button className="back" onClick={back}><ArrowLeft size={18} /> Sports</button>

      <div className="player">
        <iframe
          key={stream.iframe}
          src={stream.iframe}
          title={`${e.name}, ${stream.label}`}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
        />
      </div>

      {e.sources.length > 1 && (
        <div className="stream-sources">
          <div className="genre-chips" role="group" aria-label="Stream source">
            {e.sources.map((s, i) => (
              <button key={s.iframe} className="genre-chip" aria-pressed={s === stream} onClick={() => setPick({ id, source: i })}>{s.label}</button>
            ))}
          </div>
          <p className="muted">If the stream stalls, try another source.</p>
        </div>
      )}

      <div className="match-head" style={teamColors(e)}>
        <h1>{e.name}</h1>
        <p className="match-when">
          <span>{e.league}</span>
          {status === 'live' && <><LiveBug /><span>{countdown(e.start, now)}</span></>}
          {status === 'upcoming' && <span>Starts {day || 'today'} at {kickoff(e.start)}</span>}
          {status === 'channel' && <span>24/7 channel</span>}
        </p>
      </div>

      {others.length > 0 && (
        <section className="sports-block also" aria-labelledby="also-on">
          <div className="sports-head"><h2 id="also-on">Also on now</h2></div>
          <div className="grid match-grid">
            {others.map((x) => <MatchTile key={x.id} e={x} now={now} />)}
          </div>
        </section>
      )}
    </div>
  )
}
