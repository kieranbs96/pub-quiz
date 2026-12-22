'use client'

import { useState } from 'react'
import { Crown, Trophy } from 'lucide-react'
import type { GameView } from '@/src/play/view'
import type { RoomCommandInput } from '@/src/rooms/client'
import type { OpenLobby } from '@/src/rooms/view'
import { Button } from '../ui/button'
import { useConfirm } from '../lobby/use-confirm'
import { secondsLeft, useServerClock } from '../play/stage-banner'

type Send = (command: RoomCommandInput) => Promise<{ error?: string }>
type Finale = NonNullable<GameView['finale']>
type Place = Finale['revealed'][number]
type FinaleCommand = Extract<RoomCommandInput, { action: 'finale' }>['command']

const ordinal = (n: number) => {
  const tail = n % 100
  if (tail >= 11 && tail <= 13) return `${n}th`
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`
}
// Shared places read "=2", as in the standings.
const placeLabel = (place: Place, all: Place[]) =>
  all.filter((p) => p.rank === place.rank).length > 1
    ? `=${ordinal(place.rank)}`
    : ordinal(place.rank)

function useNames(view: OpenLobby) {
  const byId = new Map(view.teams.map((t) => [t.id, t]))
  return (id: string) => {
    const team = byId.get(id)
    return team ? `${team.emoji} ${team.name}` : 'A team that left'
  }
}

// After a finale command the focused button often disappears: keep focus on the section.
const focusOn = (id: string) => () => document.getElementById(id)?.focus()

function Guess({ send, large }: { send: Send; large: boolean }) {
  const [value, setValue] = useState('')
  const [problem, setProblem] = useState('')
  const [pending, setPending] = useState(false)
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (pending) return
        const number = Number(value.replace(/,/g, ''))
        if (!value.trim() || !Number.isFinite(number)) return setProblem('Enter a number.')
        setProblem('')
        setPending(true)
        void send({ action: 'guess', value: number }).finally(() => setPending(false))
      }}
    >
      <label
        htmlFor="tiebreak-guess"
        className={`grid flex-1 gap-1 ${large ? 'text-[clamp(1.25rem,1.8vw,3rem)]' : ''}`}
      >
        Your guess (one try, sealed until everyone answers)
        <input
          id="tiebreak-guess"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={!!problem}
          aria-describedby={problem ? 'guess-problem' : undefined}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 rounded-lg border-2 border-line bg-background p-3 text-lg"
        />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? 'Sending…' : 'Submit guess'}
      </Button>
      {problem && (
        <p id="guess-problem" role="alert" className="w-full text-accent">
          {problem}
        </p>
      )}
    </form>
  )
}

function Tiebreak({
  finale,
  game,
  host,
  send,
  name,
  large,
}: {
  finale: Finale
  game: GameView
  host: boolean
  send: Send
  name: (id: string) => string
  large: boolean
}) {
  const now = useServerClock(game.now)
  const sharing = useConfirm()
  const open = finale.tiebreak
  const left = open ? secondsLeft(open.closesAt, now) : null
  const text = large ? 'text-[clamp(1.25rem,1.8vw,3.25rem)]' : ''
  const play = (command: FinaleCommand) =>
    void send({ action: 'finale', command, expect: game.version }).then(focusOn('tiebreak-heading'))
  return (
    <section aria-labelledby="tiebreak-heading" className={`grid gap-4 ${text}`}>
      <h2
        id="tiebreak-heading"
        tabIndex={-1}
        className={`font-display font-bold ${large ? 'text-[clamp(2rem,4vw,7rem)]' : 'text-4xl'}`}
      >
        Tie-break{open ? ` ${open.number}` : ''}
      </h2>
      {finale.last && (
        <div className="grid gap-1 rounded-xl border border-line p-3">
          <p>
            Answer:{' '}
            <strong>
              {finale.last.answer} {finale.last.unit}
            </strong>
            .{' '}
            {finale.last.outcome === 'tie'
              ? 'Still tied: the closest teams go again.'
              : finale.last.outcome === 'repeat'
                ? 'Nobody answered, so it goes again.'
                : 'We have a winner.'}
          </p>
          <ul>
            {finale.last.guesses.map((g) => (
              <li key={g.teamId}>
                {name(g.teamId)}: {g.value} ({g.distance} away)
              </li>
            ))}
          </ul>
        </div>
      )}
      {open ? (
        <>
          <p className={large ? 'question' : 'text-xl font-semibold'}>{open.prompt}</p>
          <p className="text-subtle">
            Answer in {open.unit}. Closest wins. {open.answered} of {open.contenders.length} tied
            teams have answered
            {left !== null && left > 0 ? `; ${left} seconds left` : '; time is up'}.
          </p>
          <p className="text-subtle">Tied: {open.contenders.map(name).join(', ')}</p>
          {open.canGuess && <Guess send={send} large={large} />}
          {open.guess !== null && <p>Your sealed guess: {open.guess}</p>}
        </>
      ) : (
        <p className="text-subtle">
          Joint leaders on points. The host will start a closest-number tie-break.
        </p>
      )}
      {host && (
        <div className="flex flex-wrap gap-2">
          {open ? (
            <>
              <Button
                disabled={open.answered < open.contenders.length && (left ?? 0) > 0}
                onClick={() => play('resolve')}
              >
                Reveal the result
              </Button>
              <Button variant="outline" onClick={() => play('extendTiebreak')}>
                Add 30 seconds
              </Button>
            </>
          ) : (
            <Button onClick={() => play('tiebreak')}>Start tie-break</Button>
          )}
          {sharing.confirming ? (
            <>
              <Button id={sharing.confirmId} onClick={() => play('share')}>
                Yes, declare joint winners
              </Button>
              <Button variant="outline" onClick={sharing.cancel}>
                Keep going
              </Button>
            </>
          ) : (
            <Button id={sharing.triggerId} variant="outline" onClick={sharing.start}>
              Declare joint winners
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

function Podium({
  finale,
  name,
  large,
}: {
  finale: Finale
  name: (id: string) => string
  large: boolean
}) {
  if (!finale.podium) return null
  const winners = finale.podium.filter((p) => p.rank === 1).length
  return (
    <section aria-labelledby="podium-heading" className="grid gap-3">
      <h2
        id="podium-heading"
        className={`flex items-center gap-3 font-display font-bold ${large ? 'text-[clamp(2.5rem,5vw,8rem)]' : 'text-5xl'}`}
      >
        <Trophy size="1em" aria-hidden className="text-(--highlight)" />
        {finale.joint ? 'Joint winners' : winners === 1 ? 'Winner' : 'Winners'}
      </h2>
      <ol className="grid gap-2 sm:grid-cols-3">
        {finale.podium.map((p) => (
          <li
            key={p.teamId}
            className={`grid gap-1 rounded-2xl border-2 p-4 ${p.rank === 1 ? 'border-(--highlight)' : 'border-line'}`}
          >
            <span className="label text-secondary">{placeLabel(p, finale.podium!)}</span>
            <span
              className={`font-display font-bold ${large ? 'text-[clamp(1.5rem,2.5vw,4.5rem)]' : 'text-2xl'}`}
            >
              {p.rank === 1 && (
                <Crown size="0.9em" aria-hidden className="mr-2 inline text-(--highlight)" />
              )}
              {name(p.teamId)}
            </span>
            <span className="font-mono tabular-nums">{p.total} points</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

// One always-mounted live region: its text changes, so screen readers announce each step.
function announce(finale: Finale, name: (id: string) => string) {
  if (finale.stage === 'tiebreak') {
    if (finale.tiebreak) return `Tie-break ${finale.tiebreak.number} is open.`
    if (finale.last) return `Tie-break answer: ${finale.last.answer} ${finale.last.unit}.`
    return 'Joint leaders on points.'
  }
  if (finale.winners)
    return `${finale.joint ? 'Joint winners' : 'Winner'}: ${finale.winners.map(name).join(', ')}.`
  const newest = finale.revealed[0]
  return newest
    ? `${placeLabel(newest, finale.revealed)}: ${name(newest.teamId)}, ${newest.total} points.`
    : ''
}

export function FinaleView({
  game,
  view,
  send,
  large = false,
}: {
  game: GameView
  view: OpenLobby
  send: Send
  large?: boolean
}) {
  const finale = game.finale
  const name = useNames(view)
  const host = view.you.canManage
  if (!finale) return null
  const live = (
    <p className="sr-only" role="status" aria-live="polite">
      {announce(finale, name)}
    </p>
  )
  if (finale.stage === 'tiebreak')
    return (
      <>
        {live}
        <Tiebreak finale={finale} game={game} host={host} send={send} name={name} large={large} />
      </>
    )
  const play = (command: FinaleCommand) =>
    void send({ action: 'finale', command, expect: game.version }).then(focusOn('results-heading'))
  // Up to 20 places must fit a TV: split into two columns when crowded.
  const columns = large && finale.revealed.length > 10 ? 'grid-cols-2 gap-x-[3vw]' : ''
  return (
    <section aria-labelledby="results-heading" className="grid gap-[2vh]">
      {live}
      <h2
        id="results-heading"
        tabIndex={-1}
        className={`font-display font-bold ${large ? 'text-[clamp(2rem,4vw,7rem)]' : 'text-4xl'}`}
      >
        Final results
      </h2>
      <Podium finale={finale} name={name} large={large} />
      {finale.revealed.length > 0 && (
        <ol
          className={`grid ${columns} ${large ? 'text-[clamp(1rem,1.6vw,3rem)]' : 'text-lg'}`}
          aria-label="Places revealed so far"
        >
          {finale.revealed.map((p) => (
            <li
              key={p.teamId}
              className="flex justify-between gap-4 border-t border-line py-[0.6vh]"
            >
              <span>
                <span className="mr-3 font-mono tabular-nums">
                  {placeLabel(p, finale.revealed)}
                </span>
                {name(p.teamId)}
              </span>
              <span className="font-mono tabular-nums">{p.total}</span>
            </li>
          ))}
        </ol>
      )}
      {finale.stage === 'ceremony' && !host && (
        <p className="text-subtle">The host is revealing the places, from last to first.</p>
      )}
      {host && finale.stage === 'ceremony' && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => play('step')}>
            {finale.remaining > 1
              ? 'Reveal the next place'
              : finale.joint
                ? 'Reveal the joint winners'
                : 'Reveal the winner'}
          </Button>
          <Button variant="outline" onClick={() => play('skip')}>
            Skip to full results
          </Button>
        </div>
      )}
    </section>
  )
}
