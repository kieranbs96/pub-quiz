import { NextResponse, type NextRequest } from 'next/server'
import { setSession } from '@/src/access/cookie'
import { newSession, sessionCookie, sessionDigest, validGrant } from '@/src/access/session'
import { consume, findSession, issue } from '@/src/access/store'
import { readHost } from '@/src/questions/plans-store'
import { readCommand } from '@/src/read-command'
import { roomCommand, type RoomCommand } from '@/src/rooms/commands'
import { inviteDigest, inviteToken } from '@/src/rooms/invite'
import { channelFor, publish } from '@/src/rooms/realtime'
import {
  change,
  createRoom,
  join,
  lookup,
  react,
  readLobby,
  type Locator,
  type Mutation,
} from '@/src/rooms/store'
import { projectLobby } from '@/src/rooms/view'
import { admit, finishRound, hostCommand, saveAnswer, startGame } from '@/src/play/store'
import { extendBallot, override, reserveJoker, rule, vote } from '@/src/play/marking-store'
import { guess, hostFinale } from '@/src/play/finale-store'

const refusals = {
  missing: [404, 'That room isn’t open. Check the code with your host.'],
  locked: [403, 'The host has locked entry to this room.'],
  full: [409, 'This room is full.'],
  taken: [409, 'Another team is already using that name.'],
  removed: [403, 'The host removed your team from this room.'],
  forbidden: [403, 'You can’t do that in this room.'],
  hosting: [409, 'You’re already hosting a room. Close it before opening another.'],
  busy: [503, 'Couldn’t reserve a room code. Please try again.'],
  slow: [429, 'Slow down a little.'],
  unprepared: [409, 'Prepare a quiz first.'],
  closed: [409, 'This question is closed. That answer wasn’t saved.'],
  stale: [409, 'A newer answer is already saved.'],
  invalid: [400, 'That answer isn’t valid for this question.'],
  stage: [409, 'That isn’t possible at this point in the quiz.'],
  paused: [409, 'The quiz is paused.'],
  end: [409, 'Every question in this round is already out.'],
  finished: [409, 'This quiz has finished.'],
  empty: [409, 'At least one team needs to join first.'],
  playing: [409, 'The quiz has already started.'],
  pending: [409, 'Some answers still need a ruling or a vote.'],
  outdated: [409, 'The quiz had already moved on, so that wasn’t applied. Showing the latest.'],
  ballot: [409, 'The other teams are voting on your answer, so this question can’t be voided.'],
  voting: [409, 'Voting on this answer has closed.'],
  extension: [409, 'This can’t be extended any further.'],
  exhausted: [
    409,
    'No unused number questions are left for a tie-break. Declare joint winners instead.',
  ],
} as const
type Refusal = keyof typeof refusals

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
function refuse(error: string) {
  const [status, message] = refusals[error as Refusal] ?? refusals.forbidden
  return reply({ error: message }, status)
}

function scope(action: RoomCommand['action']) {
  if (action === 'view') return undefined
  if (action === 'lookup' || action === 'join') return 'join'
  if (action === 'answer') return 'answer'
  return action === 'react' ? 'react' : 'room'
}

function sessionScope(action: RoomCommand['action']) {
  if (action === 'view' || action === 'answer' || action === 'react') return action
  return 'room'
}

function locate(via: Extract<RoomCommand, { action: 'lookup' }>['via']): Locator {
  return 'code' in via ? { code: via.code } : { inviteDigest: inviteDigest(via.invite) }
}

async function joinRoom(command: Extract<RoomCommand, { action: 'join' }>, token: string) {
  const digest = sessionDigest(token)
  let session = digest ? await findSession(digest) : undefined
  let fresh: string | undefined
  if (!session) {
    const next = newSession()
    await issue(next.digest, null)
    session = await findSession(next.digest)
    fresh = next.token
  }
  if (!session) return reply({ error: 'Rooms are unavailable. Please try again.' }, 503)
  const result = await join(session.id, locate(command.via), command.member)
  const response = 'error' in result ? refuse(result.error) : reply({ ok: true })
  if ('revision' in result) await publish(result.roomId, 'changed', { revision: result.revision })
  if (fresh) setSession(response, fresh)
  return response
}

async function create(token: string, team: Extract<RoomCommand, { action: 'create' }>['team']) {
  const digest = sessionDigest(token)
  const host = digest ? await readHost(digest) : undefined
  if (!host || !validGrant(token, host.grant))
    return reply({ error: 'Unlock hosting on the homepage to continue.' }, 403)
  if (!host.plan) return reply({ error: 'Prepare a quiz first.' }, 409)
  const result = await createRoom(host.id, team)
  return 'error' in result ? refuse(result.error) : reply({ ok: true })
}

function playCommand(command: RoomCommand, sessionId: string) {
  if (command.action === 'start') return startGame(sessionId)
  if (command.action === 'play')
    return hostCommand(sessionId, command.command, {
      ...(command.discard === undefined ? {} : { discard: command.discard }),
      ...(command.expect === undefined ? {} : { expect: command.expect }),
    })
  if (command.action === 'rule')
    return rule(sessionId, command.position, command.group, command.correct)
  if (command.action === 'override') return override(sessionId, command.position, command.change)
  if (command.action === 'vote') return vote(sessionId, command.position, command.accept)
  if (command.action === 'ballot') return extendBallot(sessionId, command.position)
  if (command.action === 'joker') return reserveJoker(sessionId, command.round)
  if (command.action === 'finale') return hostFinale(sessionId, command.command, command.expect)
  if (command.action === 'guess') return guess(sessionId, command.value)
  if (command.action === 'finish') return finishRound(sessionId, command.finished)
  if (command.action === 'admit') return admit(sessionId, command.teamId, command.accept)
  return undefined
}

async function handle(command: RoomCommand, token: string) {
  const limit = scope(command.action)
  if (limit && !(await consume(limit)))
    return reply({ error: 'Too many requests. Wait a minute and try again.' }, 429)
  if (command.action === 'lookup') {
    const room = await lookup(locate(command.via))
    return room ? reply({ room }) : refuse('missing')
  }
  if (command.action === 'join') return joinRoom(command, token)
  if (command.action === 'create') return create(token, command.team)
  const digest = sessionDigest(token)
  const session = digest ? await findSession(digest) : undefined
  if (session && !(await consume(sessionScope(command.action), session.id)))
    return reply({ error: 'Slow down a little.' }, 429)
  if (command.action === 'view') {
    const lobby = session ? await readLobby(session.id, command.live ?? true) : null
    if (!lobby) return reply({ view: null })
    // A read that materialised a lock or pause tells everyone else to refresh.
    if (lobby.advanced)
      await publish(lobby.roomId, 'changed', { revision: lobby.advanced.revision })
    const shareable = lobby.state.me.role !== 'player'
    const view = projectLobby(lobby.state, shareable ? inviteToken(lobby.roomId) : undefined)
    // Only current members learn the channel name.
    return reply(view.status === 'open' ? { view, channel: channelFor(lobby.roomId) } : { view })
  }
  if (!session) return refuse('forbidden')
  if (command.action === 'react') {
    const sent = await react(session.id)
    if ('error' in sent) return refuse(sent.error)
    await publish(sent.roomId, 'reaction', { teamId: sent.teamId, emoji: command.emoji })
    return reply({ ok: true })
  }
  if (command.action === 'answer') {
    const saved = await saveAnswer(session.id, command)
    if ('error' in saved) return refuse(saved.error)
    // Answered counts matter only to the host: other devices ignore this event.
    if (saved.notify)
      await publish(saved.notify.roomId, 'progress', { revision: saved.notify.revision })
    return reply({ ok: true, seq: saved.seq })
  }
  const played = await playCommand(command, session.id)
  if (played) {
    if ('error' in played) return refuse(played.error)
    await publish(played.roomId, 'changed', { revision: played.revision })
    return reply({ ok: true, revision: played.revision })
  }
  const result = await change(session.id, command as Mutation)
  if ('error' in result) return refuse(result.error)
  await publish(result.roomId, 'changed', { revision: result.revision })
  return reply({ ok: true, revision: result.revision })
}

export async function POST(request: NextRequest) {
  const command = await readCommand(request, roomCommand, 4096)
  if (typeof command === 'number') return reply({ error: 'Invalid room request.' }, command)
  try {
    return await handle(command, request.cookies.get(sessionCookie)?.value ?? '')
  } catch (error) {
    // Only the error class and SQLSTATE: no message, cookie, code, names or connection detail.
    const kind = error instanceof Error ? error.name : 'unknown'
    const state =
      typeof (error as { code?: unknown })?.code === 'string'
        ? (error as { code: string }).code
        : ''
    // eslint-disable-next-line no-console -- see above
    console.error('Room request failed', kind, /^[0-9A-Z]{5}$/.test(state) ? state : '')
    return reply({ error: 'Rooms are unavailable. Please try again.' }, 503)
  }
}
