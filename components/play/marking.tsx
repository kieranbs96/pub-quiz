'use client'

import { useState } from 'react'
import { Check, CircleSlash, Clock, Minus, Sparkles, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import type { GameView } from '@/src/play/view'
import type { RoomCommandInput } from '@/src/rooms/client'
import { Button } from '../ui/button'
import { secondsLeft, useServerClock } from './stage-banner'

type Send = (command: RoomCommandInput) => Promise<{ error?: string }>
type Reveal = GameView['reveals'][number]

// Never colour alone: every mark has an icon and a text label.
const marks = {
  correct: { icon: Check, label: 'Correct', tone: 'text-(--success)' },
  incorrect: { icon: X, label: 'Incorrect', tone: 'text-accent' },
  pending: { icon: Clock, label: 'Under review', tone: 'text-subtle' },
  void: { icon: CircleSlash, label: 'Void: no points for anyone', tone: 'text-subtle' },
  blank: { icon: Minus, label: 'No answer', tone: 'text-subtle' },
} as const

function MarkLabel({ mark }: { mark: NonNullable<Reveal['mark']> }) {
  const { icon: Icon, label, tone } = marks[mark]
  return (
    <p className={`flex items-center gap-1 font-semibold ${tone}`}>
      <Icon size={18} aria-hidden />
      {label}
    </p>
  )
}

export function Reveals({ game, large = false }: { game: GameView; large?: boolean }) {
  if (!game.reveals.length)
    return <p className="text-subtle">Answers are locked. The host will reveal them shortly.</p>
  // Announce the newest reveal once, including this team's own mark.
  const latest = game.reveals.at(-1)
  const spoken = latest
    ? `Question ${latest.position + 1}: ${latest.answer}.${latest.mark ? ` Your answer: ${marks[latest.mark].label}.` : ''}`
    : ''
  return (
    <section aria-labelledby="reveals-heading" className="grid gap-4">
      <h2 id="reveals-heading" className="font-display text-2xl font-bold">
        Answers
      </h2>
      <p className="sr-only" role="status" aria-live="polite">
        {spoken}
      </p>
      <ol className="grid gap-3">
        {game.reveals.map((r) => (
          <li key={r.position} className="grid gap-2 rounded-2xl border border-line bg-surface p-4">
            <p className="label text-secondary">Question {r.position + 1}</p>
            <p className={large ? 'question' : 'font-medium'}>{r.prompt}</p>
            <p className={large ? 'text-3xl font-bold' : 'text-lg font-bold'}>{r.answer}</p>
            {r.fact && <p className="text-subtle">{r.fact}</p>}
            {r.percent !== null && (
              <p className="text-sm">
                {r.percent}% of teams got this right
                {r.provisional ? ' so far (some answers are under review)' : ''}
              </p>
            )}
            {r.mark && <MarkLabel mark={r.mark} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

export function Ballots({ game, send }: { game: GameView; send: Send }) {
  const now = useServerClock(game.now)
  if (!game.ballots.length) return null
  return (
    <section
      aria-labelledby="ballot-heading"
      className="grid gap-3 rounded-2xl border-2 border-secondary p-4"
    >
      <h2 id="ballot-heading" className="font-display text-2xl font-bold">
        Your vote
      </h2>
      <p className="sr-only" role="status" aria-live="polite">
        {game.ballots.length === 1
          ? 'Vote on the host’s answer.'
          : `Vote on ${game.ballots.length} of the host’s answers.`}
      </p>
      <p className="text-subtle">
        The host can’t rule on their own answer, so the other teams decide. The majority of votes
        cast wins; a tie keeps it marked incorrect.
      </p>
      {game.ballots.map((b) => (
        <article key={b.position} className="grid gap-2" aria-labelledby={`ballot-${b.position}`}>
          <h3 id={`ballot-${b.position}`} className="font-semibold">
            Question {b.position + 1}: {b.prompt}
          </h3>
          <p>
            Correct answer: <strong>{b.answer}</strong>
          </p>
          <p>
            The host answered: <strong>{b.submission}</strong>
          </p>
          <p className="text-sm text-subtle">{secondsLeft(b.closesAt, now)} seconds left to vote</p>
          <div className="flex flex-wrap gap-2">
            <Button
              aria-pressed={b.vote === true}
              onClick={() => void send({ action: 'vote', position: b.position, accept: true })}
            >
              <ThumbsUp size={18} aria-hidden />
              Accept
            </Button>
            <Button
              variant="outline"
              aria-pressed={b.vote === false}
              onClick={() => void send({ action: 'vote', position: b.position, accept: false })}
            >
              <ThumbsDown size={18} aria-hidden />
              Reject
            </Button>
          </div>
        </article>
      ))}
    </section>
  )
}

export function JokerPicker({ game, send }: { game: GameView; send: Send }) {
  const joker = game.joker
  // Show the choice immediately; the server's next view confirms or corrects it.
  const [choice, setChoice] = useState({
    server: joker?.reserved ?? null,
    local: joker?.reserved ?? null,
  })
  if (joker && joker.reserved !== choice.server)
    setChoice({ server: joker.reserved, local: joker.reserved })
  if (!joker) return null
  const label = (round: number) => `Round ${round + 1}`
  const pick = (round: number | null) => {
    setChoice((c) => ({ ...c, local: round }))
    void send({ action: 'joker', round }).then((r) => {
      if (r.error) setChoice((c) => ({ ...c, local: c.server }))
    })
  }
  return (
    <section
      aria-labelledby="joker-heading"
      className="grid gap-3 rounded-2xl border border-line p-4"
    >
      <h2 id="joker-heading" className="label flex items-center gap-2 text-(--highlight)">
        <Sparkles size={16} aria-hidden />
        Your joker
      </h2>
      {joker.applied !== null ? (
        <p>
          Doubling {label(joker.applied)}.{' '}
          {joker.reserved === null ? 'Applied automatically to the final round.' : ''}
        </p>
      ) : (
        <fieldset className="grid gap-2">
          <legend className="mb-1">Double one round’s points. Only you can see this choice.</legend>
          {joker.options.map((option) => (
            <label key={option.round} className="choice min-h-12! p-2!">
              <input
                type="radio"
                name="joker"
                checked={choice.local === option.round}
                onChange={() => pick(option.round)}
              />
              {label(option.round)}: {option.category}
            </label>
          ))}
          <label className="choice min-h-12! p-2!">
            <input
              type="radio"
              name="joker"
              checked={choice.local === null}
              onChange={() => pick(null)}
            />
            Decide later (used on the final round if you don’t choose)
          </label>
        </fieldset>
      )}
    </section>
  )
}

export function OwnScore({ game }: { game: GameView }) {
  if (!game.score) return null
  const round = game.score.round
  return (
    <section
      aria-labelledby="score-heading"
      className="grid gap-1 rounded-2xl border-2 border-(--highlight) p-4"
    >
      <h2 id="score-heading" className="label text-secondary">
        Round {game.round + 1} results
      </h2>
      {round ? (
        <p className="text-2xl font-bold">
          {round.total} {round.total === 1 ? 'point' : 'points'}
          {round.bonus > 0 && (
            <span className="text-(--highlight)"> including {round.bonus} joker bonus</span>
          )}
        </p>
      ) : (
        <p>This round doesn’t count.</p>
      )}
      <p>Total so far: {game.score.total}</p>
    </section>
  )
}
