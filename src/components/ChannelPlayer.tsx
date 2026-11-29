import Hls from 'hls.js'
import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

// Native <video> for a live IPTV channel. Loads the raw .m3u8 with hls.js (Safari plays HLS
// natively). Channels in channels.ts are CORS-open, so the stream is fetched straight from the CDN
// with no /api/stream proxy — and, being a direct HLS feed rather than an ad-wrapped iframe, there
// are no popup/overlay ads. Unlike NativePlayer there's no resume/episodes/intro (live has no
// timeline), so it ships the browser's own controls instead of Cucuflix's custom ones.
export default function ChannelPlayer({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    setFailed(false)
    let hls: Hls | undefined
    if (Hls.isSupported()) {
      hls = new Hls({ liveSyncDurationCount: 4 })
      hls.on(Hls.Events.ERROR, (_e, data) => { if (data.fatal) setFailed(true) })
      hls.loadSource(url)
      hls.attachMedia(video)
    } else {
      video.src = url // Safari native HLS
      const onError = () => setFailed(true)
      video.addEventListener('error', onError)
      return () => video.removeEventListener('error', onError)
    }
    return () => hls?.destroy()
  }, [url])

  if (failed) return (
    <div className="np-error">
      <TriangleAlert size={30} aria-hidden="true" />
      <p>This channel is offline right now. Free channels come and go — try another.</p>
    </div>
  )
  return <video ref={ref} controls autoPlay playsInline />
}
