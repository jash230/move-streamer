// TV remotes and keyboards: arrow keys move focus between cards. ←/→ stay in a row,
// ↑/↓ jump to the card nearest horizontally in the row above or below.
const CARD = '.row-scroll .card, .grid .card'

const centerX = (el: Element) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2 }

export function nextCard(from: HTMLElement | null, key: string): HTMLElement | undefined {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.row-scroll, .grid'))
  const cards = (row: HTMLElement) => Array.from(row.querySelectorAll<HTMLElement>('.card[href]'))
  const row = from?.closest<HTMLElement>('.row-scroll, .grid')
  if (!from || !row) return rows.flatMap(cards)[0] // nothing focused yet: start at the first card
  const inRow = cards(row)
  const i = inRow.indexOf(from)
  if (key === 'ArrowLeft') return inRow[i - 1]
  if (key === 'ArrowRight') return inRow[i + 1]
  const x = centerX(from)
  const y = from.getBoundingClientRect().top
  // Grids wrap, so "the row below" is the cards whose top is below this one, in this grid or the next row.
  const below = (c: HTMLElement) => c.getBoundingClientRect().top > y + 4
  const above = (c: HTMLElement) => c.getBoundingClientRect().top < y - 4
  const r = rows.indexOf(row)
  const ordered = key === 'ArrowDown' ? rows.slice(r) : rows.slice(0, r + 1).reverse()
  for (const candidate of ordered) {
    const pool = cards(candidate).filter(key === 'ArrowDown' ? below : above)
    if (!pool.length) continue
    const top = key === 'ArrowDown' ? Math.min(...pool.map((c) => c.getBoundingClientRect().top)) : Math.max(...pool.map((c) => c.getBoundingClientRect().top))
    const line = pool.filter((c) => Math.abs(c.getBoundingClientRect().top - top) < 4)
    return line.reduce((a, b) => (Math.abs(centerX(b) - x) < Math.abs(centerX(a) - x) ? b : a))
  }
}

export function startSpatialNav() {
  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || e.altKey || e.metaKey || e.ctrlKey) return
    const active = document.activeElement as HTMLElement | null
    const onCard = active?.matches(CARD)
    // Leave arrows alone in fields, the player, menus, and on the page itself for ↑/↓ scrolling.
    if (!onCard && (active !== document.body || e.key === 'ArrowUp' || e.key === 'ArrowDown')) return
    const target = nextCard(onCard ? active : null, e.key)
    if (!target) return
    e.preventDefault()
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  document.addEventListener('keydown', onKey)
  return () => document.removeEventListener('keydown', onKey)
}
