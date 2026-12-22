import { z } from 'zod'
import { parseRoomCode } from '../room-code'
import { emojis, teamSchema } from './identity'
import { answerLength } from '../play/answers'

const hostPlay = [
  'present',
  'countdown',
  'extend',
  'cancel',
  'close',
  'next',
  'pause',
  'resume',
  'reveal',
  'revealAll',
  'results',
  'end',
] as const
const position = z.int().min(0).max(14)

const code = z
  .string()
  .max(32)
  .transform((value, context) => {
    const parsed = parseRoomCode(value)
    if (!parsed) context.addIssue({ code: 'custom', message: 'Use six digits' })
    return parsed ?? ''
  })
export const via = z.union([
  z.strictObject({ code }),
  z.strictObject({ invite: z.string().regex(/^[\w-]{43}$/) }),
])
const member = z.discriminatedUnion('as', [
  z.strictObject({ as: z.literal('team'), team: teamSchema }),
  z.strictObject({ as: z.literal('display') }),
])

export const roomCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), team: teamSchema.nullable() }),
  z.strictObject({ action: z.literal('lookup'), via }),
  z.strictObject({ action: z.literal('join'), via, member }),
  // Devices report whether they are on live updates, so the host can be warned about polling.
  z.strictObject({ action: z.literal('view'), live: z.boolean().optional() }),
  z.strictObject({ action: z.literal('start') }),
  z.strictObject({
    action: z.literal('play'),
    command: z.enum(hostPlay),
    discard: z.boolean().optional(),
    // The game version the host was looking at; commands against an older state are refused (M11).
    expect: z.int().min(0).optional(),
  }),
  z.strictObject({
    action: z.literal('rule'),
    position,
    group: z.string().max(answerLength * 4),
    correct: z.boolean(),
  }),
  z.strictObject({
    action: z.literal('override'),
    position,
    change: z.union([
      z.strictObject({ accept: z.string().trim().min(1).max(answerLength) }),
      z.strictObject({ voided: z.boolean() }),
    ]),
  }),
  z.strictObject({ action: z.literal('vote'), position, accept: z.boolean() }),
  z.strictObject({ action: z.literal('ballot'), position }),
  z.strictObject({ action: z.literal('joker'), round: z.int().min(0).max(9).nullable() }),
  z.strictObject({
    action: z.literal('finale'),
    command: z.enum(['tiebreak', 'resolve', 'extendTiebreak', 'share', 'step', 'skip']),
    expect: z.int().min(0).optional(),
  }),
  z.strictObject({ action: z.literal('guess'), value: z.number().finite() }),
  z.strictObject({
    action: z.literal('answer'),
    round: z.int().min(0).max(9),
    position: z.int().min(0).max(14),
    value: z.union([z.string().max(answerLength * 4), z.number(), z.boolean(), z.null()]),
    seq: z.int().min(1).max(Number.MAX_SAFE_INTEGER),
  }),
  z.strictObject({ action: z.literal('finish'), finished: z.boolean() }),
  z.strictObject({ action: z.literal('admit'), teamId: z.uuid(), accept: z.boolean() }),
  z.strictObject({ action: z.literal('team'), team: teamSchema }),
  z.strictObject({ action: z.literal('ready'), ready: z.boolean() }),
  z.strictObject({ action: z.literal('leave') }),
  z.strictObject({ action: z.literal('entry'), locked: z.boolean() }),
  z.strictObject({ action: z.literal('remove'), teamId: z.uuid() }),
  z.strictObject({ action: z.literal('close') }),
  z.strictObject({ action: z.literal('react'), emoji: z.enum(emojis) }),
])
export type RoomCommand = z.infer<typeof roomCommand>
