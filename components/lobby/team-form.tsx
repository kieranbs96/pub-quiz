'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Dices, Shuffle } from 'lucide-react'
import {
  colours,
  emojis,
  nameLength,
  randomIdentity,
  teamSchema,
  type TeamIdentity,
} from '@/src/rooms/identity'
import { Button } from '../ui/button'

export const swatches: Record<TeamIdentity['colour'], string> = {
  coral: '#ff6b6b',
  mint: '#54e3b2',
  yellow: '#ffd166',
  lavender: '#b39dff',
  sky: '#69b7ff',
  orange: '#ff9f5a',
  pink: '#ff8fc7',
  lime: '#b8e05a',
}

export function TeamForm({
  initial,
  submitLabel,
  pending,
  onSubmit,
  children,
  focusName = false,
  error = '',
}: {
  initial?: TeamIdentity
  submitLabel: string
  pending: boolean
  onSubmit: (team: TeamIdentity) => void
  children?: ReactNode
  focusName?: boolean
  error?: string
}) {
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focusName) nameInput.current?.focus()
  }, [focusName])
  const [team, setTeam] = useState<TeamIdentity>(() => initial ?? randomIdentity())
  const [invalid, setInvalid] = useState('')
  // Server refusals (such as a taken name) appear beside the field they concern.
  const problem = invalid || error
  const update = (patch: Partial<TeamIdentity>) => {
    setTeam((current) => ({ ...current, ...patch }))
    setInvalid('')
  }
  return (
    <form
      noValidate
      className="grid min-w-0 gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        const parsed = teamSchema.safeParse(team)
        if (!parsed.success) {
          setInvalid(parsed.error.issues[0]?.message ?? 'Check your team name.')
          nameInput.current?.focus()
          return
        }
        onSubmit(parsed.data)
      }}
    >
      <div className="grid gap-2">
        <label htmlFor={`${id}-name`} className="font-semibold">
          Team name
        </label>
        <div className="flex min-w-0 flex-wrap gap-2">
          <input
            id={`${id}-name`}
            ref={nameInput}
            className="min-w-0 flex-1 rounded-lg border-2 border-line bg-background p-3"
            value={team.name}
            maxLength={nameLength}
            autoComplete="off"
            aria-invalid={!!problem}
            aria-describedby={problem ? `${id}-problem` : undefined}
            onChange={(event) => update({ name: event.target.value })}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => update({ name: randomIdentity(new Set([team.name])).name })}
          >
            <Dices size={18} aria-hidden />
            Random name
          </Button>
        </div>
        {problem && (
          <p id={`${id}-problem`} role="alert" className="font-medium text-accent">
            {problem}
          </p>
        )}
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">Emoji</legend>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
          {emojis.map((emoji) => (
            <label key={emoji} className="choice min-h-12! justify-center p-2! text-2xl">
              <input
                type="radio"
                name={`${id}-emoji`}
                className="sr-only"
                checked={team.emoji === emoji}
                onChange={() => update({ emoji })}
              />
              <span>{emoji}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">Colour</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {colours.map((colour) => (
            <label key={colour} className="choice min-h-12! p-2! capitalize">
              <input
                type="radio"
                name={`${id}-colour`}
                checked={team.colour === colour}
                onChange={() => update({ colour })}
              />
              <span
                aria-hidden
                className="size-5 shrink-0 rounded-full border border-line"
                style={{ background: swatches[colour] }}
              />
              {colour}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => update(randomIdentity(new Set([team.name])))}
        >
          <Shuffle size={18} aria-hidden />
          Randomise all
        </Button>
        {children}
      </div>
    </form>
  )
}
