'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PubSubClient, RealtimeChannel } from '@ably/pubsub-device'
import { nextDeadline } from '@/src/play/drafts'
import { roomRequest, type RoomCommandInput } from '@/src/rooms/client'
import type { LobbyView, OpenLobby } from '@/src/rooms/view'

export type Connection = 'connecting' | 'live' | 'polling'
export type Reaction = { key: number; teamId: string; emoji: string }

const heartbeatMs = 20_000
const hiddenMs = 15_000
const reactionMs = 3_500
const notifyDelayMs = 750
const pollMs = () => 3_000 + Math.random() * 2_000

// Describe roster changes once, for screen readers. Reactions are never announced.
export function describeChanges(before: OpenLobby | undefined, after: OpenLobby) {
  if (!before) return ''
  const old = new Map(before.teams.map((team) => [team.id, team]))
  const fresh = new Set(after.teams.map((team) => team.id))
  const notes: string[] = []
  for (const team of after.teams) {
    const previous = old.get(team.id)
    if (!previous) notes.push(`${team.name} joined.`)
    else if (previous.ready !== team.ready)
      notes.push(`${team.name} ${team.ready ? 'is ready' : 'is no longer ready'}.`)
  }
  for (const team of before.teams) if (!fresh.has(team.id)) notes.push(`${team.name} left.`)
  if (before.entry !== after.entry)
    notes.push(after.entry === 'locked' ? 'Entry is locked.' : 'Entry is open.')
  return notes.join(' ')
}

async function authorise(): Promise<unknown> {
  const response = await fetch('/api/rooms/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error('Live updates unavailable')
  return response.json()
}

function useRealtime(
  channelName: string | undefined,
  onChange: (revision: number, kind: 'changed' | 'progress') => void,
  onReaction: (teamId: string, emoji: string) => void,
) {
  const [connection, setConnection] = useState<Connection>('connecting')
  const handlers = useRef({ onChange, onReaction })
  useEffect(() => {
    handlers.current = { onChange, onReaction }
  })
  useEffect(() => {
    if (!channelName) return
    let client: PubSubClient | undefined
    let channel: RealtimeChannel | undefined
    let stopped = false
    // Loaded in the browser only; never part of a server render.
    // Device package: every connection carries the session's client ID from its token.
    void import('@ably/pubsub-device').then(({ createClient }) => {
      if (stopped) return
      client = createClient({
        authCallback: (_params, done) => {
          authorise().then(
            (token) => done(null, token as never),
            () => done('Live updates unavailable', null),
          )
        },
        closeOnUnload: true,
      })
      client.connection.on((change) => {
        setConnection(change.current === 'connected' ? 'live' : 'polling')
        if (change.current === 'connected')
          handlers.current.onChange(Number.MAX_SAFE_INTEGER, 'changed')
      })
      channel = client.channels.get(channelName)
      void channel.subscribe((message) => {
        const data = message.data as { revision?: unknown; teamId?: unknown; emoji?: unknown }
        if (
          (message.name === 'changed' || message.name === 'progress') &&
          typeof data.revision === 'number'
        )
          handlers.current.onChange(data.revision, message.name)
        if (
          message.name === 'reaction' &&
          typeof data.teamId === 'string' &&
          typeof data.emoji === 'string'
        )
          handlers.current.onReaction(data.teamId, data.emoji)
      })
    })
    return () => {
      stopped = true
      channel?.unsubscribe()
      client?.close()
    }
  }, [channelName])
  return connection
}

export function useLobby() {
  const [view, setView] = useState<LobbyView | null>()
  const [channel, setChannel] = useState<string>()
  const [error, setError] = useState('')
  const [commandError, setCommandError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [reactions, setReactions] = useState<Reaction[]>([])
  const latest = useRef<OpenLobby | undefined>(undefined)
  const running = useRef<Promise<void> | null>(null)
  const again = useRef(false)
  const live = useRef(false)
  const counter = useRef(0)

  const load = useCallback(async () => {
    const result = await roomRequest({ action: 'view', live: live.current })
    if (result.error) {
      setError(result.error)
      return
    }
    setError('')
    const next = result.view ?? null
    if (next?.status === 'open') {
      const note = describeChanges(latest.current, next)
      if (note) setAnnouncement(note)
      latest.current = next
    }
    setView(next)
    setChannel(result.channel)
  }, [])

  // A notification that arrives mid-refresh triggers one more refresh instead of being lost.
  // A request during a refresh joins the running cycle, which loads once more; callers (such as
  // a command waiting for its result) only resume when the newest view has arrived.
  const refresh = useCallback(() => {
    if (running.current) {
      again.current = true
      return running.current
    }
    running.current = (async () => {
      try {
        do {
          again.current = false
          await load()
        } while (again.current)
      } finally {
        running.current = null
      }
    })()
    return running.current
  }, [load])

  const addReaction = useCallback((teamId: string, emoji: string) => {
    const key = ++counter.current
    setReactions((all) => [...all.slice(-11), { key, teamId, emoji }])
    setTimeout(() => setReactions((all) => all.filter((r) => r.key !== key)), reactionMs)
  }, [])

  // Coalesce bursts of notifications into one refresh, so 20 teams answering cannot exhaust a
  // device's request budget. Progress events only matter to the host.
  const queued = useRef<ReturnType<typeof setTimeout> | null>(null)
  const connection = useRealtime(
    view?.status === 'open' ? channel : undefined,
    (revision, kind) => {
      if (kind === 'progress' && !latest.current?.you.canManage) return
      if (revision <= (latest.current?.revision ?? 0) || queued.current) return
      queued.current = setTimeout(() => {
        queued.current = null
        void refresh()
      }, notifyDelayMs)
    },
    addReaction,
  )

  useEffect(() => {
    live.current = connection === 'live'
  }, [connection])

  // Wake exactly when a server deadline passes, so locks and expiries appear without waiting
  // for the next heartbeat. The server decides; this only asks it promptly.
  const game = view?.status === 'open' ? view.game : null
  // Wake for the next server deadline still ahead: countdown, lock or ballot close. Past
  // deadlines (such as an earlier lock) are ignored, or every device would refresh constantly.
  const deadline = game
    ? nextDeadline(game.now, [
        game.lockAt,
        game.countdownEndsAt,
        ...game.ballots.map((b) => b.closesAt),
        ...(game.host?.review?.ballots ?? []).filter((b) => b.open).map((b) => b.closesAt),
        game.display?.nextChange,
        game.finale?.tiebreak?.closesAt,
      ])
    : undefined
  const serverNow = game?.now
  useEffect(() => {
    if (!deadline || !serverNow) return
    const wait = Date.parse(deadline) - Date.parse(serverNow) + 300
    const timer = setTimeout(() => void refresh(), Math.max(wait, 300))
    return () => clearTimeout(timer)
  }, [deadline, serverNow, refresh])

  // Heartbeat keeps presence current; polling takes over whenever realtime is not connected.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      const delay = document.hidden ? hiddenMs : connection === 'live' ? heartbeatMs : pollMs()
      timer = setTimeout(() => void refresh().finally(schedule), delay)
    }
    timer = setTimeout(() => void refresh().finally(schedule), 0)
    const resume = () => {
      if (!document.hidden) void refresh()
    }
    document.addEventListener('visibilitychange', resume)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [connection, refresh])

  const send = useCallback(
    async (command: RoomCommandInput) => {
      // Command errors persist until the next command; refreshes never clear them.
      const result = await roomRequest(command)
      setCommandError(result.error ?? '')
      // Refresh after refusals too, so a stale or conflicting command shows the current state.
      if (command.action !== 'react' && command.action !== 'answer') await refresh()
      return result
    },
    [refresh],
  )

  return {
    view,
    error,
    commandError,
    announcement,
    reactions,
    connection,
    send,
    addReaction,
    refresh,
  }
}
