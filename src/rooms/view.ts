import { projectGame, type PlayState } from '../play/view'
import type { TeamIdentity } from './identity'

export const maxTeams = 20
export const maxDisplays = 3
const connectedSeconds = 45
const hostAwaySeconds = 60

export type Role = 'host' | 'player' | 'display'
export type LobbyState = {
  now: Date
  room: {
    code: string
    revision: number
    entry: 'open' | 'locked'
    closed: boolean
    pool: 'draft' | 'verified'
    hostRole: 'playing' | 'quizmaster'
    categories: string[]
    hostSeen: Date
  }
  teams: (TeamIdentity & { id: string; ready: boolean; seen: Date; host: boolean })[]
  displays: number
  me: { role: Role; status: 'active' | 'pending' | 'removed'; teamId: string | null }
  // The room's latest game, if any; projected per role by the play module.
  play?: PlayState | null
}

const age = (now: Date, then: Date) => (now.getTime() - then.getTime()) / 1000

// Explicit allowlist. The room's question plan never enters this projection.
export function projectLobby(state: LobbyState, invite?: string) {
  const { now, room, me } = state
  if (me.status === 'removed') return { status: 'removed' as const }
  if (room.closed) return { status: 'closed' as const }
  const teams = state.teams.map(({ id, name, emoji, colour, ready, seen, host }) => ({
    id,
    name,
    emoji,
    colour,
    ready,
    connected: age(now, seen) < connectedSeconds,
    host,
  }))
  const shareable = me.role !== 'player' && invite
  return {
    status: 'open' as const,
    revision: room.revision,
    code: room.code,
    entry: room.entry,
    rehearsal: room.pool === 'draft',
    hostPlays: room.hostRole === 'playing',
    rounds: room.categories,
    hostAway: age(now, room.hostSeen) > hostAwaySeconds,
    teams,
    displays: state.displays,
    capacity: { teams: teams.length, max: maxTeams, ready: teams.filter((t) => t.ready).length },
    you: {
      role: me.role,
      teamId: me.teamId,
      canManage: me.role === 'host',
      pending: me.status === 'pending',
    },
    game: state.play ? projectGame(state.play) : null,
    ...(shareable ? { invite } : {}),
  }
}
export type LobbyView = ReturnType<typeof projectLobby>
export type OpenLobby = Extract<LobbyView, { status: 'open' }>
