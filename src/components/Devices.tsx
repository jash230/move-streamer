import { Copy, Smartphone, UserPlus, UsersRound, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSession } from '../auth'
import { addProfile, createSyncCode, redeemSyncCode, removeProfile, switchProfile, useProfiles } from '../profiles'

// Profiles and sync codes, on My List. Profiles are for a shared, signed-out browser:
// a signed-in account already keeps one person's things apart.
export default function Devices() {
  const session = useSession()
  return (
    <section className="devices" aria-label="Profiles and devices">
      {!session && <Profiles />}
      <SyncCode />
    </section>
  )
}

function Profiles() {
  const { active, names } = useProfiles()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (addProfile(name)) { setName(''); setAdding(false) }
  }
  return (
    <div className="devices-card">
      <h2><UsersRound size={20} aria-hidden="true" /> Profiles</h2>
      <p className="muted">Sharing this device? Each profile keeps its own list and Continue Watching.</p>
      <ul className="profiles">
        {names.map((n) => (
          <li key={n}>
            <button type="button" className={n === active ? 'profile on' : 'profile'} aria-pressed={n === active} onClick={() => switchProfile(n)}>
              <span className="profile-initial" aria-hidden="true">{n[0].toUpperCase()}</span>{n}
            </button>
            {n !== active && (
              <button type="button" className="profile-remove" aria-label={`Remove profile ${n}`} onClick={() => confirm(`Remove ${n} and its list?`) && removeProfile(n)}>
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
        <li>
          {adding ? (
            <form onSubmit={submit} className="profile-form">
              <label className="sr-only" htmlFor="profile-name">Profile name</label>
              <input id="profile-name" autoFocus maxLength={20} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
              <button type="submit" className="btn btn-secondary">Add</button>
            </form>
          ) : (
            <button type="button" className="profile" onClick={() => setAdding(true)}><UserPlus size={16} aria-hidden="true" /> Add profile</button>
          )}
        </li>
      </ul>
    </div>
  )
}

function SyncCode() {
  const [code, setCode] = useState<string>()
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<string>()
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setStatus(undefined)
    try { await fn() } catch (e) { setStatus(e instanceof Error ? e.message : 'Something went wrong') } finally { setBusy(false) }
  }
  return (
    <div className="devices-card">
      <h2><Smartphone size={20} aria-hidden="true" /> Move to another device</h2>
      <p className="muted">Get a code here, type it on the other device. It copies your list and progress, and works for 24 hours.</p>
      {code ? (
        <p className="sync-code">
          <strong aria-label={`Your code: ${code.split('').join(' ')}`}>{code}</strong>
          <button type="button" className="icon-btn" aria-label="Copy code" onClick={() => navigator.clipboard?.writeText(code)}><Copy size={16} aria-hidden="true" /></button>
        </p>
      ) : (
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => run(async () => setCode(await createSyncCode()))}>Get a code</button>
      )}
      <form className="profile-form" onSubmit={(e) => { e.preventDefault(); void run(async () => { await redeemSyncCode(input); setInput(''); setStatus('Done: your list and progress are here now.') }) }}>
        <label className="sr-only" htmlFor="sync-code">Code from another device</label>
        <input id="sync-code" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Enter a code" maxLength={8} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
        <button type="submit" className="btn btn-secondary" disabled={busy || input.trim().length !== 8}>Use code</button>
      </form>
      {status && <p className="muted" role="status">{status}</p>}
    </div>
  )
}
