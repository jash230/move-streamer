// Cloudflare Worker running the same HLS proxy as api/stream.ts. On Vercel every proxied video
// byte counted as Fast Origin Transfer (10 GB/month on Hobby, which paused the site); Workers
// don't bill bandwidth. The site is on another origin, so hls.js needs CORS headers.
import { GET } from '../api/stream.js'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
}

export default {
  async fetch(request: Request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    const res = await GET(request)
    const out = new Response(res.body, res)
    for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v)
    return out
  },
}
