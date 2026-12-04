import Hls from 'hls.js'
import { Maximize, Minimize, Pause, Play, TriangleAlert, Volume2, VolumeX } from 'lucide-react'
import { type CSSProperties, useEffect, useRef, useState } from 'react'

type WebkitFullscreenVideo = HTMLVideoElement & {
  webkitDisplayingFullscreen?: boolean
  webkitEnterFullscreen?: () => void
  webkitExitFullscreen?: () => void
}

// Within this many seconds of the live edge counts as "live"; past it the Live pill dims and a click
// (or the auto-snap on load) jumps back to the edge.
const LIVE_EDGE = 10

// Native <video> for a live IPTV channel. Loads the raw .m3u8 with hls.js (Safari plays HLS natively).
// Channels in channels.ts are CORS-open, so the stream is fetched straight from the CDN with no
// proxy, and — being a direct HLS feed, not an ad-wrapped iframe — there are no popup/overlay ads.
// It ships Cucuflix's own controls instead of the browser's (which sit behind live and look nothing
// like the rest of the site): on load it snaps to the live edge, the seek bar scrubs back through the
// feed's DVR window, and the Live pill shows/returns to the edge.
export default function ChannelPlayer({ url }: { url: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const snappedRef = useRef(false)

  const [failed, setFailed] = useState(false)
  const [paused, setPaused] = useState(true)
  const [waiting, setWaiting] = useState(true)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [cur, setCur] = useState(0)
  const [seekStart, setSeekStart] = useState(0)
  const [seekEnd, setSeekEnd] = useState(0)
  const [buffered, setBuffered] = useState(0)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    setFailed(false)
    snappedRef.current = false
    if (Hls.isSupported()) {
      const hls = new Hls({ liveSyncDurationCount: 1 }) // start one segment from the edge: the newest moment that plays without stalling
      hlsRef.current = hls
      hls.on(Hls.Events.ERROR, (_e, data) => { if (data.fatal) setFailed(true) })
      hls.loadSource(url)
      hls.attachMedia(video)
      return () => { hls.destroy(); hlsRef.current = null }
    }
    hlsRef.current = null
    video.src = url // Safari native HLS
    const onError = () => setFailed(true)
    video.addEventListener('error', onError)
    return () => video.removeEventListener('error', onError)
  }, [url])

  // Track fullscreen changes (incl. the user pressing Esc).
  useEffect(() => {
    const video = videoRef.current as WebkitFullscreenVideo | null
    const onChange = () => {
      const target = wrapRef.current?.parentElement
      setFullscreen(document.fullscreenElement === target || Boolean(video?.webkitDisplayingFullscreen))
    }
    document.addEventListener('fullscreenchange', onChange)
    video?.addEventListener('webkitbeginfullscreen', onChange)
    video?.addEventListener('webkitendfullscreen', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      video?.removeEventListener('webkitbeginfullscreen', onChange)
      video?.removeEventListener('webkitendfullscreen', onChange)
    }
  }, [])

  useEffect(() => () => clearTimeout(hideTimer.current), [])

  const v = () => videoRef.current
  // Reveal the controls, then hide them again after a pause in activity while playing.
  const poke = () => {
    setShowControls(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => { const el = v(); if (el && !el.paused) setShowControls(false) }, 2600)
  }
  const liveEdge = () => {
    const el = v()
    if (!el) return 0
    const sync = hlsRef.current?.liveSyncPosition
    if (sync != null && Number.isFinite(sync)) return sync
    const s = el.seekable
    return s.length ? s.end(s.length - 1) : el.currentTime
  }
  // Jump to the live edge and start. If the browser blocks autoplay with sound, retry muted so it
  // still starts at the most recent moment (the mute button lets the viewer bring sound back).
  const snapToLive = () => {
    const el = v()
    if (!el) return
    el.currentTime = liveEdge()
    el.play().catch(() => { el.muted = true; void el.play().catch(() => {}) })
  }
  const togglePlay = () => { const el = v(); if (!el) return; if (el.paused) void el.play().catch(() => {}); else el.pause() }
  const setVol = (val: number) => { const el = v(); if (!el) return; el.volume = val; el.muted = val === 0 }
  const toggleMute = () => { const el = v(); if (el) el.muted = !el.muted }
  const toggleFullscreen = async () => {
    const video = videoRef.current as WebkitFullscreenVideo | null
    const target = wrapRef.current?.parentElement
    if (!video || !target) return
    if (document.fullscreenElement === target) { await document.exitFullscreen(); return }
    if (video.webkitDisplayingFullscreen) { video.webkitExitFullscreen?.(); return }
    if (target.requestFullscreen) {
      try { await target.requestFullscreen(); return } catch { /* Try native video fullscreen (iOS). */ }
    }
    video.webkitEnterFullscreen?.()
  }

  const dvr = seekEnd - seekStart
  // Measured from where playback is held (hls.js sits a segment back), not the raw end, so normal live play counts as live.
  const atLive = seekEnd <= 0 || liveEdge() - cur < LIVE_EDGE
  // At live the bar shows full so it never looks delayed; scrubbed back it shows the real position.
  const shown = atLive ? seekEnd : cur
  const pct = (n: number) => (dvr > 0 ? `${Math.min(100, Math.max(0, ((n - seekStart) / dvr) * 100))}%` : '100%')

  if (failed) return (
    <div className="np-error">
      <TriangleAlert size={30} aria-hidden="true" />
      <p>This channel is offline right now. Free channels come and go — try another.</p>
    </div>
  )

  return (
    <div
      ref={wrapRef}
      className={`np${showControls || paused ? ' np-active' : ''}`}
      onMouseMove={poke}
      onTouchStart={poke}
    >
      <video
        ref={videoRef}
        playsInline
        onClick={togglePlay}
        onPlay={() => { setPaused(false); poke() }}
        onPause={() => { setPaused(true); setShowControls(true) }}
        onWaiting={() => setWaiting(true)}
        onCanPlay={() => { setWaiting(false); if (!snappedRef.current) { snappedRef.current = true; snapToLive() } }}
        onPlaying={() => setWaiting(false)}
        onTimeUpdate={(e) => {
          const el = e.currentTarget
          setCur(el.currentTime)
          const s = el.seekable
          if (s.length) { setSeekStart(s.start(0)); setSeekEnd(s.end(s.length - 1)) }
        }}
        onProgress={(e) => { const b = e.currentTarget.buffered; if (b.length) setBuffered(b.end(b.length - 1)) }}
        onVolumeChange={(e) => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume) }}
      />

      {waiting && <div className="np-spinner" aria-label="Loading" />}

      {paused && !waiting && (
        <button className="np-big" onClick={togglePlay} aria-label="Play">
          <Play size={40} fill="currentColor" />
        </button>
      )}

      <div className="np-bar">
        <input
          className="np-seek"
          type="range"
          min={seekStart}
          max={seekEnd || 0}
          step="any"
          value={shown}
          onChange={(e) => { const el = v(); if (el) el.currentTime = Number(e.target.value) }}
          style={{ '--played': pct(shown), '--buffered': pct(buffered) } as CSSProperties}
          aria-label="Seek through the live feed"
          disabled={dvr <= 0}
        />
        <div className="np-row">
          <button className="np-btn" onClick={togglePlay} aria-label={paused ? 'Play' : 'Pause'}>
            {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
          </button>

          <div className="np-vol">
            <button className="np-btn" onClick={toggleMute} aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}>
              {muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
            <input
              className="np-volrange"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => setVol(Number(e.target.value))}
              style={{ '--played': `${(muted ? 0 : volume) * 100}%` } as CSSProperties}
              aria-label="Volume"
            />
          </div>

          <button
            className={`np-live${atLive ? ' np-live-on' : ''}`}
            onClick={snapToLive}
            aria-label={atLive ? 'Playing live' : 'Jump to live'}
            title={atLive ? 'Live' : 'Jump to live'}
          >
            <span className="np-live-dot" aria-hidden="true" /> Live
          </button>

          <button className="np-btn np-fs" onClick={() => void toggleFullscreen()} aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
            {fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
          </button>
        </div>
      </div>
    </div>
  )
}
