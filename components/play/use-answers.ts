'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { mergeDrafts, nextSeq, readDrafts, type Entry } from '@/src/play/drafts'
import type { AnswerValue, GameView } from '@/src/play/view'
import { roomRequest } from '@/src/rooms/client'

const debounceMs = 500
const retryMs = 3_000
// A pause can begin and end between two refreshes, so held drafts retry on their own too.
const heldRetryMs = 3_000
const maxRetryMs = 30_000
const draftPrefix = 'pub-quiz:drafts:'
type Sheet = NonNullable<GameView['sheet']>

// Scoped to one game: drafts can never leak into another room or quiz.
function storageKey(game: GameView) {
  return `${draftPrefix}${game.id}:${game.round}`
}

function forgetOthers(keep: string) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const name = localStorage.key(i)
      if (name?.startsWith(draftPrefix) && name !== keep) localStorage.removeItem(name)
    }
  } catch {
    // Storage blocked: nothing to clear.
  }
}

function persist(key: string, entries: Record<number, Entry>) {
  const unsent = Object.fromEntries(
    Object.entries(entries)
      .filter(([, e]) => e.status !== 'saved' && e.status !== 'rejected')
      .map(([position, { value, seq }]) => [position, { value, seq }]),
  )
  try {
    if (Object.keys(unsent).length) localStorage.setItem(key, JSON.stringify(unsent))
    else localStorage.removeItem(key)
  } catch {
    // Storage blocked: drafts live in memory for this page only.
  }
}

function load(key: string, sheet: Sheet) {
  forgetOthers(key)
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    raw = null
  }
  return mergeDrafts(sheet.answers, readDrafts(raw))
}

// Saves selections immediately and text after 500 ms of inactivity. Shows only real
// acknowledgements; retries transient failures while the server still accepts answers.
export function useAnswers(game: GameView, sheet: Sheet, refresh: () => void) {
  const key = storageKey(game)
  const [entries, setEntries] = useState<Record<number, Entry>>(() => load(key, sheet))
  const state = useRef({
    key,
    entries,
    accepting: game.accepting,
    round: game.round,
    locked: game.stage === 'locked',
  })
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const lastSeq = useRef(0)
  const attempts = useRef(new Map<number, number>())
  const retry = useRef<(position: number) => void>(() => undefined)
  // Parents may pass a fresh callback each render; keep timers and callbacks independent of that.
  const refreshLatest = useRef(refresh)
  useEffect(() => {
    refreshLatest.current = refresh
  }, [refresh])

  // Retries back off (3 s, 6 s, 12 s … up to 30 s) so a long pause or outage stays quiet.
  const backoff = useCallback((position: number, base: number) => {
    const tries = (attempts.current.get(position) ?? 0) + 1
    attempts.current.set(position, tries)
    return Math.min(base * 2 ** (tries - 1), maxRetryMs)
  }, [])

  const update = useCallback((position: number, patch: (e: Entry | undefined) => Entry) => {
    const next = { ...state.current.entries, [position]: patch(state.current.entries[position]) }
    state.current.entries = next
    persist(state.current.key, next)
    setEntries(next)
  }, [])

  // New round or game: start from the server sheet plus any unsent local drafts.
  useEffect(() => {
    if (state.current.key === key) return
    const fresh = load(key, sheet)
    state.current = {
      key,
      entries: fresh,
      accepting: game.accepting,
      round: game.round,
      locked: game.stage === 'locked',
    }
    // Reset when the round changes.
    setEntries(fresh)
  }, [key, sheet, game.accepting, game.round, game.stage])

  // Adopt newer saved answers from another tab of the same team.
  useEffect(() => {
    for (const answer of sheet.answers) {
      const local = state.current.entries[answer.position]
      if (!local || answer.seq > local.seq)
        update(answer.position, () => ({ value: answer.value, seq: answer.seq, status: 'saved' }))
    }
  }, [sheet.answers, update])

  const submit = useCallback(
    async (position: number) => {
      timers.current.delete(position)
      const entry = state.current.entries[position]
      if (!entry || entry.status === 'saved' || entry.status === 'rejected') return
      const { seq, value } = entry
      const round = state.current.round
      update(position, (e) => ({ ...(e ?? entry), status: 'saving' }))
      const result = await roomRequest({ action: 'answer', round, position, value, seq })
      const current = state.current.entries[position]
      if (!current || current.seq !== seq) return // a newer edit is on its way
      if (!result.error) {
        attempts.current.delete(position)
        update(position, (e) => ({ ...(e ?? entry), status: 'saved' }))
      } else if (result.status === 409 && /newer/.test(result.error)) {
        update(position, (e) => ({ ...(e ?? entry), status: 'saved' }))
        refreshLatest.current()
      } else if (result.status === 409 && !state.current.locked && /closed/.test(result.error)) {
        // Paused or between deadlines: keep the draft and send it when answers reopen.
        update(position, (e) => ({ ...(e ?? entry), status: 'held' }))
        timers.current.set(
          position,
          setTimeout(() => retry.current(position), backoff(position, heldRetryMs)),
        )
      } else if (result.status === 0 || result.status === 429 || (result.status ?? 0) >= 500) {
        update(position, (e) => ({ ...(e ?? entry), status: 'offline' }))
        if (state.current.accepting)
          timers.current.set(
            position,
            setTimeout(() => retry.current(position), backoff(position, retryMs)),
          )
      } else {
        update(position, (e) => ({
          ...(e ?? entry),
          status: 'rejected',
          error: result.error ?? 'Not saved',
        }))
      }
    },
    [update, backoff],
  )

  useEffect(() => {
    retry.current = (position) => void submit(position)
  }, [submit])

  const flush = useCallback(() => {
    for (const [position, timer] of timers.current) {
      clearTimeout(timer)
      timers.current.delete(position)
    }
    for (const [position, entry] of Object.entries(state.current.entries))
      if (entry.status === 'pending' || entry.status === 'offline' || entry.status === 'held')
        void submit(Number(position))
  }, [submit])

  const edit = useCallback(
    (position: number, value: AnswerValue, immediate: boolean) => {
      if (!state.current.accepting) return
      lastSeq.current = nextSeq(
        Math.max(lastSeq.current, state.current.entries[position]?.seq ?? 0),
        Date.now(),
      )
      const seq = lastSeq.current
      update(position, () => ({ value, seq, status: 'pending' }))
      clearTimeout(timers.current.get(position))
      timers.current.set(
        position,
        setTimeout(() => void submit(position), immediate ? 0 : debounceMs),
      )
    },
    [submit, update],
  )

  // Closing, finalising or leaving the page: send everything now.
  useEffect(() => {
    state.current.accepting = game.accepting
    state.current.locked = game.stage === 'locked'
    // Flush when closing, and again when answers reopen after a pause or reconnection.
    if (game.stage === 'finalising' || game.accepting) flush()
    // Once locked, anything never acknowledged is reported as not saved rather than retried.
    if (game.stage === 'locked')
      for (const [position, entry] of Object.entries(state.current.entries))
        if (entry.status !== 'saved' && entry.status !== 'rejected')
          update(Number(position), (e) => ({
            ...(e ?? entry),
            status: 'rejected',
            error: 'Not saved before the round closed',
          }))
  }, [game.accepting, game.stage, flush, update])
  useEffect(() => {
    const away = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', away)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', away)
      window.removeEventListener('pagehide', flush)
    }
  }, [flush])
  // Pending debounce and retry timers belong to this sheet: clear them only when it unmounts.
  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const timer of pending.values()) clearTimeout(timer)
    }
  }, [])

  return { entries, edit, flush }
}
