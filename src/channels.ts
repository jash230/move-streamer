// Ad-free live sports channels: raw HLS feeds played natively in ChannelPlayer (no iframe, so no
// popup/overlay ads). Curated from iptv-org's sports list (https://iptv-org.github.io/iptv/) down
// to feeds that are (1) live, (2) CORS-open so hls.js can read them straight from the CDN with no
// proxy, and (3) not FAST/ad-stitched platforms (Amagi, Xumo, Pluto, Brightcove SSAI, …).
//
// These are 24/7 broadcaster/channel feeds, not per-game event streams — they complement the
// ppv.st live games on /sports rather than replacing them. Free IPTV feeds come and go, so expect
// some to drop offline; ChannelPlayer shows an "offline" notice and the list stays short on
// purpose. If one dies for good, drop it here; re-probe iptv-org's sports.m3u for replacements.
export interface Channel {
  // URL slug + React key.
  slug: string
  name: string
  // Broad grouping shown under the name, e.g. "Golf", "Football".
  group: string
  logo?: string
  // Direct CORS-open .m3u8.
  url: string
}

// Probed 2026-11-29: every feed below returned 200 with `Access-Control-Allow-Origin: *` over
// https, down to the segment, so hls.js reads it straight from the CDN. Most recognizable first.
export const CHANNELS: Channel[] = [
  { slug: 'bein-sports', name: 'beIN Sports USA', group: 'Soccer', logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d6/BeIN_Sports_logo_%28vertical_version%29.svg/500px-BeIN_Sports_logo_%28vertical_version%29.svg.png', url: 'https://tvsen6.aynaott.com/beinsports/index.m3u8' },
  { slug: 'nfl-network', name: 'NFL Network', group: 'American football', logo: 'https://upload.wikimedia.org/wikipedia/en/thumb/8/8f/NFL_Network_logo.svg/960px-NFL_Network_logo.svg.png', url: 'https://tvsen6.aynaott.com/nfl/index.m3u8' },
  { slug: 'eurosport-1', name: 'Eurosport 1', group: 'Multi-sport', logo: 'https://i.imgur.com/olQJgm7.png', url: 'https://s7.iptv-24.net/1439/playlist.m3u8' },
  { slug: 'eurosport-2', name: 'Eurosport 2', group: 'Multi-sport', logo: 'https://i.imgur.com/f56dHgR.png', url: 'https://s7.iptv-24.net/1452/playlist.m3u8' },
  { slug: 'golf-channel', name: 'Golf Channel', group: 'Golf', logo: 'https://i.imgur.com/Lgux6Ik.png', url: 'https://tvsen6.aynaott.com/golfchannel/index.m3u8' },
  { slug: 'marquee', name: 'Marquee Sports Network', group: 'Baseball', logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/56/Marquee_Sports_Network_Logo.svg/960px-Marquee_Sports_Network_Logo.svg.png', url: 'https://tvsen6.aynaott.com/MarqueeSportsNetwork/index.m3u8' },
  { slug: 'dd-sports', name: 'DD Sports HD', group: 'Multi-sport', logo: 'https://dtil.tmsimg.com/assets/s158255_ld_h15_aa.png?lock=720x540', url: 'https://cdn.pishow.tv/ott/live/1161/master.m3u8' },
  { slug: 'cricket-gold', name: 'Cricket Gold', group: 'Cricket', logo: 'https://resources.cricket-australia.pulselive.com/cricket-australia/photo/2025/07/25/836eddae-4329-4542-ad17-dcd37e9d951a/Cricket-Gold-1920x1080_noBG.png', url: 'https://streams2.sofast.tv/ptnr-yupptv/title-cricketgold/v1/master/611d79b11b77e2f571934fd80ca1413453772ac7/b2048bb8-1686-4432-aa50-647245383e0c/manifest.m3u8' },
  { slug: 'ktv-sport', name: 'KTV Sport', group: 'Multi-sport', logo: 'https://i.imgur.com/R1hGX1d.png', url: 'https://kwtspta.cdn.mangomolo.com/sp/smil:sp.stream.smil/chunklist.m3u8' },
  { slug: 'ktv-sport-plus', name: 'KTV Sport Plus', group: 'Multi-sport', logo: 'https://i.imgur.com/l4oX0gf.png', url: 'https://kwtsplta.cdn.mangomolo.com/spl/smil:spl.stream.smil/chunklist.m3u8' },
  { slug: 'sky-racing', name: 'Sky Racing 1', group: 'Racing', logo: 'https://i.imgur.com/Hf0EiaW.png', url: 'https://636ffd31f0e12.streamlock.net/RacingStream1/RacingStream1/playlist.m3u8' },
  { slug: 'fightbox', name: 'FightBox HD', group: 'Combat sports', logo: 'https://i.imgur.com/mRsnztA.png', url: 'https://nosignal1.antenaplay.ro/hls/fightbox-hd/index.m3u8' },
  { slug: 'kabaddi-24x7', name: 'Kabaddi 24x7', group: 'Kabaddi', logo: 'https://papaji.freetvindia.com/media/kabaddi_24x7.png', url: 'https://samitaorigin.tangotv.in/KABADDI24X7/SAMITAORIGIN/index.m3u8' },
  { slug: '30a-golf', name: '30A Golf', group: 'Golf', logo: 'https://i.imgur.com/Lv53nh4.png', url: 'https://30a-tv.com/feeds/vidaa/golf.m3u8' },
  { slug: 'al-iraqia-sport', name: 'Al Iraqia Sport', group: 'Multi-sport', logo: 'https://i.imgur.com/DrrlxTO.png', url: 'https://imn-live.esite-lab.com/hls/iraqia-sports-1.m3u8' },
]

// Probe each feed's playlist (they're CORS-open) and keep the ones that answer with a real HLS
// manifest. One probe per page load, shared by every caller.
// shortcut: a live manifest doesn't prove the segments play, upgrade to a segment fetch if dead tiles slip through.
let probe: Promise<Channel[]> | undefined
const isOnline = (c: Channel) =>
  fetch(c.url, { signal: AbortSignal.timeout(6000) })
    .then(async (r) => r.ok && (await r.text()).includes('#EXTM3U'))
    .catch(() => false)
export const onlineChannels = () =>
  (probe ??= Promise.all(CHANNELS.map(isOnline)).then((up) => CHANNELS.filter((_, i) => up[i])))

export const channelBySlug = (slug: string) => CHANNELS.find((c) => c.slug === slug)
