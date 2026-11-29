import { useEffect, useState } from 'react'
import { getTrailer, type MediaType } from '../api'

// Muted autoplay costs data and motion, so it's off for reduced motion, Save-Data and touch screens.
export const canPreview = () =>
  typeof window !== 'undefined' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
  window.matchMedia('(hover: hover)').matches &&
  !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

// The trailer key once `active` has held for `delay` ms; undefined otherwise.
export function useTrailerPreview(type: MediaType, id: number, active: boolean, delay: number) {
  const [key, setKey] = useState<string>()
  useEffect(() => {
    setKey(undefined)
    if (!active || !canPreview()) return
    let alive = true
    const t = setTimeout(() => { void getTrailer(type, id).then((k) => alive && setKey(k)) }, delay)
    return () => { alive = false; clearTimeout(t) }
  }, [type, id, active, delay])
  return key
}

// A silent, chromeless, looping YouTube player that never takes clicks (the card or hero under it does).
export default function TrailerPreview({ videoKey, className }: { videoKey: string; className: string }) {
  return (
    <iframe
      className={className}
      src={`https://www.youtube-nocookie.com/embed/${videoKey}?autoplay=1&mute=1&controls=0&loop=1&playlist=${videoKey}&playsinline=1&rel=0&modestbranding=1&disablekb=1&iv_load_policy=3`}
      title="Trailer preview"
      allow="autoplay; encrypted-media"
      tabIndex={-1}
      aria-hidden="true"
    />
  )
}
