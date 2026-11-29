// Sync codes: POST stores a browser's list and progress under a short code for a day; GET with
// ?code= hands it to another device. No accounts or passwords, so codes are long enough not to guess.
import { error, json } from './_lib/http.js'
import { clientIp, overLimit, redis } from './_lib/redis.js'

const TTL = 24 * 3600
const MAX_BYTES = 512 * 1024
// No 0/O/1/I, so a code read off one screen types correctly on another.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE = /^[A-HJ-NP-Z2-9]{8}$/

export function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export async function POST(request: Request) {
  const r = redis()
  if (!r) return error('Sync codes are not available right now', 503)
  if (await overLimit(`sync:make:${clientIp(request)}`, 20, 3600)) return error('Too many codes, try again later', 429)
  const text = await request.text()
  if (text.length > MAX_BYTES) return error('Too much to sync in one code', 413)
  let data: unknown
  try { data = JSON.parse(text) } catch { return error('Invalid JSON', 400) }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return error('Invalid data', 400)
  const code = newCode()
  await r.set(`sync:code:${code}`, text, { ex: TTL })
  return json({ code, expiresIn: TTL }, 201)
}

export async function GET(request: Request) {
  const r = redis()
  if (!r) return error('Sync codes are not available right now', 503)
  // Limits guessing: 30 tries an hour per address.
  if (await overLimit(`sync:use:${clientIp(request)}`, 30, 3600)) return error('Too many tries, wait a bit', 429)
  const code = new URL(request.url).searchParams.get('code')?.toUpperCase() ?? ''
  if (!CODE.test(code)) return error('Codes are 8 letters and numbers', 400)
  const data = await r.get(`sync:code:${code}`)
  if (!data) return error('That code has expired or never existed', 404)
  return json({ data: typeof data === 'string' ? JSON.parse(data) : data })
}
