import { ArrowLeft } from 'lucide-react'
import { type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ChannelPlayer from '../components/ChannelPlayer'
import Seo from '../components/Seo'
import { channelBySlug, onlineChannels } from '../channels'
import { useAsync } from '../useAsync'
import { ChannelTile, LiveBug } from './Sports'

// Neutral fill for the .match-head accent bar (channels have no team colours).
const neutral = { '--c1': 'var(--accent)', '--c2': 'var(--surface-3)' } as CSSProperties

export default function ChannelWatch() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const channel = channelBySlug(slug)
  const { data: online = [] } = useAsync(onlineChannels, [])
  // Opened from a shared link there's no Sports page behind it to go back to.
  const back = () => (window.history.state?.idx ? navigate(-1) : navigate('/sports'))

  if (!channel) {
    return (
      <div className="page empty">
        <Seo title="Channel not found" noindex />
        <p>This channel isn't available.</p>
        <Link to="/sports" className="btn btn-primary">See live sports</Link>
      </div>
    )
  }

  // Same group first, then the rest.
  const others = online
    .filter((c) => c.slug !== slug)
    .sort((a, b) => Number(b.group === channel.group) - Number(a.group === channel.group))
    .slice(0, 12)

  return (
    <div className="watch">
      <Seo title={`${channel.name} live`} noindex />
      <button className="back" onClick={back}><ArrowLeft size={18} /> Sports</button>

      <div className="player">
        <ChannelPlayer url={channel.url} />
      </div>

      <div className="match-head" style={neutral}>
        <h1>{channel.name}</h1>
        <p className="match-when">
          <span>{channel.group}</span>
          <LiveBug />
        </p>
      </div>

      {others.length > 0 && (
        <section className="sports-block also" aria-labelledby="more-channels">
          <div className="sports-head"><h2 id="more-channels">More channels</h2></div>
          <div className="grid match-grid channels">
            {others.map((c) => <ChannelTile key={c.slug} c={c} />)}
          </div>
        </section>
      )}
    </div>
  )
}
