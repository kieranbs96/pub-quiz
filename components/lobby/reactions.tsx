'use client'

import type { OpenLobby } from '@/src/rooms/view'
import { Button } from '../ui/button'
import type { Reaction } from './use-lobby'

export const quickReactions = ['🔥', '🍺', '🧠', '🦉', '🌈', '🚀'] as const
export type QuickReaction = (typeof quickReactions)[number]

export function ReactionBar({
  send,
  disabled,
}: {
  send: (emoji: QuickReaction) => void
  disabled: boolean
}) {
  return (
    <section aria-labelledby="react-heading" className="grid gap-2">
      <h2 id="react-heading" className="label text-secondary">
        React
      </h2>
      <div className="flex flex-wrap gap-2">
        {quickReactions.map((emoji) => (
          <Button
            key={emoji}
            variant="outline"
            className="text-2xl"
            disabled={disabled}
            aria-label={`Send ${emoji}`}
            onClick={() => send(emoji)}
          >
            {emoji}
          </Button>
        ))}
      </div>
    </section>
  )
}

// Decorative and transient: hidden from assistive technology so it never interrupts.
export function ReactionStream({
  reactions,
  teams,
  large = false,
}: {
  reactions: Reaction[]
  teams: OpenLobby['teams']
  large?: boolean
}) {
  const names = new Map(teams.map((team) => [team.id, team.name]))
  return (
    <div aria-hidden className="flex min-h-16 flex-wrap items-end gap-3 overflow-hidden">
      {reactions.map((reaction) => (
        <span
          key={reaction.key}
          className={`reaction rounded-full border border-line bg-surface px-3 py-1 ${large ? 'text-3xl' : 'text-lg'}`}
        >
          {reaction.emoji} <span className="text-subtle">{names.get(reaction.teamId) ?? ''}</span>
        </span>
      ))}
    </div>
  )
}
