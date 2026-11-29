import { useSyncExternalStore } from 'react'
import { TABLES } from './sync'

// Everything the site keeps per viewer (progress, My List, watched marks), as one plain object.
export type Snapshot = Record<string, Record<string, unknown>>

export const snapshot = (): Snapshot => Object.fromEntries(TABLES.map((t) => [t.name, t.store.get()]))
const restore = (s: Snapshot | undefined) => TABLES.forEach((t) => t.store.write(s?.[t.name] ?? {}))

// Folds another copy into this browser's, keeping whichever side is newer per title (same rule as sign-in).
export function merge(incoming: Snapshot) {
  for (const t of TABLES) {
    const add = incoming[t.name]
    if (!add || typeof add !== 'object') continue
    const local = t.store.get()
    const merged = { ...local }
    for (const [k, v] of Object.entries(add)) if (!(k in local) || t.newer(v, local[k])) merged[k] = v
    t.store.write(merged)
  }
}

// Profiles on a shared, signed-out browser. The active profile lives in the normal stores; the others
// wait here, so switching is a swap and the rest of the site never knows profiles exist.
const KEY = 'cf.profiles'
export const DEFAULT_PROFILE = 'Main'
interface State { active: string; names: string[]; parked: Record<string, Snapshot> }

let state: State | undefined
const listeners = new Set<() => void>()
const read = (): State => (state ??= (() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (s && typeof s.active === 'string' && Array.isArray(s.names)) return { parked: {}, ...s }
  } catch { /* fall through */ }
  return { active: DEFAULT_PROFILE, names: [DEFAULT_PROFILE], parked: {} }
})())
const save = (next: State) => {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* quota or privacy mode */ }
  listeners.forEach((l) => l())
}

export const useProfiles = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, read, read)

export function switchProfile(name: string) {
  const s = read()
  if (name === s.active || !s.names.includes(name)) return
  const parked = { ...s.parked, [s.active]: snapshot() }
  const incoming = parked[name]
  delete parked[name]
  restore(incoming)
  save({ ...s, active: name, parked })
}

export function addProfile(raw: string) {
  const name = raw.trim().slice(0, 20)
  const s = read()
  if (!name || s.names.some((n) => n.toLowerCase() === name.toLowerCase())) return false
  save({ ...s, names: [...s.names, name] })
  switchProfile(name)
  return true
}

// Only an inactive profile can be removed, so nobody deletes the history they're looking at.
export function removeProfile(name: string) {
  const s = read()
  if (name === s.active) return
  const parked = { ...s.parked }
  delete parked[name]
  save({ ...s, names: s.names.filter((n) => n !== name), parked })
}

// ---------- Sync code: a one-off copy to another device, no account needed ----------

export async function createSyncCode(): Promise<string> {
  const res = await fetch('/api/sync-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot()) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || typeof body.code !== 'string') throw new Error(body.error ?? "Couldn't create a code")
  return body.code
}

export async function redeemSyncCode(code: string) {
  const res = await fetch(`/api/sync-code?code=${encodeURIComponent(code.trim().toUpperCase())}`)
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.data) throw new Error(body.error ?? "That code didn't work")
  merge(body.data as Snapshot)
}
