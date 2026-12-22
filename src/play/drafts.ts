import type { Answer, AnswerValue } from './view'

export type Draft = { value: AnswerValue; seq: number }
// held: refused while the quiz is paused; sent again when answers reopen.
export type SaveStatus = 'saved' | 'pending' | 'saving' | 'offline' | 'held' | 'rejected'
export type Entry = Draft & { status: SaveStatus; error?: string }

// Monotonic per device: ordering only, never a deadline.
export function nextSeq(last: number, now: number) {
  return Math.max(last + 1, Math.floor(now))
}

const isValue = (value: unknown): value is AnswerValue =>
  value === null || ['string', 'number', 'boolean'].includes(typeof value)

// Local storage is readable and editable by anyone at this browser: validate everything.
export function readDrafts(raw: string | null): Record<number, Draft> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const drafts: Record<number, Draft> = {}
    for (const [key, entry] of Object.entries(parsed)) {
      const position = Number(key)
      if (!Number.isInteger(position) || position < 0 || position > 14) continue
      if (!entry || typeof entry !== 'object') continue
      const { value, seq } = entry as Record<string, unknown>
      if (isValue(value) && typeof seq === 'number' && Number.isSafeInteger(seq))
        drafts[position] = { value, seq }
    }
    return drafts
  } catch {
    return {}
  }
}

export function mergeDrafts(saved: Answer[], drafts: Record<number, Draft>) {
  const merged: Record<number, Entry> = {}
  for (const answer of saved)
    merged[answer.position] = { value: answer.value, seq: answer.seq, status: 'saved' }
  for (const [key, draft] of Object.entries(drafts)) {
    const position = Number(key)
    if (draft.seq > (merged[position]?.seq ?? 0)) merged[position] = { ...draft, status: 'pending' }
  }
  return merged
}

// Accept "1,345" and "-3.5"; empty means no answer; anything else is NaN.
export function parseNumber(text: string): number | null {
  const cleaned = text.trim().replace(/,(?=\d{3}\b)/g, '')
  if (!cleaned) return null
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return Number.NaN
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : Number.NaN
}

// The earliest server deadline still ahead of the server's clock; past ones never re-trigger.
export function nextDeadline(serverNow: string, deadlines: (string | null | undefined)[]) {
  const now = Date.parse(serverNow)
  return deadlines
    .filter((d): d is string => !!d && Date.parse(d) > now)
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0]
}
