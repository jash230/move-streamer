import { Info, Play, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { img, type Media } from '../api'
import { useAsync } from '../useAsync'
import TrailerPreview, { useTrailerPreview } from './TrailerPreview'

const ROTATE_MS = 8000

export default function Hero({ load }: { load: () => Promise<Media[]> }) {
  const { data, loading } = useAsync(load, [])
  const items = (data ?? []).filter((m) => m.backdrop_path).slice(0, 5)
  const [i, setI] = useState(0)
  const item = items[i]
  // After the backdrop has had a moment, its trailer plays muted behind the text.
  const trailer = useTrailerPreview(item?.media_type ?? 'movie', item?.id ?? 0, Boolean(item), 2500)

  // A playing trailer holds the slide; the dots still move on.
  useEffect(() => {
    if (items.length < 2 || trailer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setI((n) => (n + 1) % items.length), ROTATE_MS)
    return () => clearTimeout(t)
  }, [items.length, i, trailer])

  if (loading) return <div className="hero hero-skeleton skeleton" aria-hidden="true" />
  if (!item) return null

  return (
    <>
    {/* The featured image, blurred, lights the dark page behind it like a screen in a theater. */}
    <div className="ambient" aria-hidden="true">
      {items.map((m, n) => (
        <img key={m.id} className={n === i ? 'active' : ''} src={img(m.backdrop_path, 'w300')} alt="" />
      ))}
    </div>
    <section className="hero" aria-label="Featured">
      {items.map((m, n) => (
        <img
          key={m.id}
          className={n === i ? 'hero-bg active' : 'hero-bg'}
          src={img(m.backdrop_path, 'w1280')}
          srcSet={`${img(m.backdrop_path, 'w780')} 780w, ${img(m.backdrop_path, 'w1280')} 1280w, ${img(m.backdrop_path, 'original')} 1920w`}
          sizes="100vw"
          alt=""
          fetchPriority={n === 0 ? 'high' : 'low'}
        />
      ))}
      {trailer && <TrailerPreview key={trailer} videoKey={trailer} className="hero-trailer" />}
      <div className="hero-shade" />
      <div className="hero-content" key={item.id}>
        <h2 className={item.title.length > 22 ? 'long' : undefined}>{item.title}</h2>
        <p className="hero-meta">
          {item.vote_average > 0 && <><Star size={14} fill="currentColor" className="star" /> {item.vote_average.toFixed(1)}</>}
          {item.date && <span>{item.date.slice(0, 4)}</span>}
          <span className="hero-kind">{item.media_type === 'tv' ? 'Series' : 'Movie'}</span>
        </p>
        <p className="hero-overview">{item.overview}</p>
        <div className="hero-actions">
          <Link to={`/${item.media_type}/${item.id}?play=1`} className="btn btn-primary">
            <Play size={18} fill="currentColor" /> Play
          </Link>
          <Link to={`/${item.media_type}/${item.id}`} className="btn btn-secondary">
            <Info size={18} /> More info
          </Link>
        </div>
      </div>
      {items.length > 1 && (
        <div className="hero-dots" role="tablist" aria-label="Featured titles">
          {items.map((m, n) => (
            <button
              key={m.id}
              role="tab"
              aria-selected={n === i}
              aria-label={m.title}
              className={n === i ? 'dot active' : 'dot'}
              onClick={() => setI(n)}
            />
          ))}
        </div>
      )}
    </section>
    </>
  )
}
