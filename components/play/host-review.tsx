'use client'

import { useState } from 'react'
import type { GameView } from '@/src/play/view'
import type { RoomCommandInput } from '@/src/rooms/client'
import type { OpenLobby } from '@/src/rooms/view'
import { Button } from '../ui/button'
import { useConfirm } from '../lobby/use-confirm'
import { secondsLeft, useServerClock } from './stage-banner'

type Send = (command: RoomCommandInput) => Promise<{ error?: string }>
type Host = NonNullable<GameView['host']>
type Review = NonNullable<Host['review']>

// Keep focus in the marking panel when the focused control disappears.
const focusMarking = () => document.getElementById('review-heading')?.focus()

// Q94: a playing host cannot void once a ballot on their own answer has opened.
function Adjust({
  position,
  voided,
  locked,
  send,
}: {
  position: number
  voided: boolean
  locked: boolean
  send: Send
}) {
  const [extra, setExtra] = useState('')
  const voiding = useConfirm()
  const id = `accept-${position}`
  return (
    <details className="rounded-xl border border-line p-3">
      <summary className="min-h-12 cursor-pointer py-3 font-semibold">
        Adjust question {position + 1}
        {voided ? ' (void)' : ''}
      </summary>
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!extra.trim()) return
          void send({ action: 'override', position, change: { accept: extra } }).then((r) => {
            if (!r.error) setExtra('')
          })
        }}
      >
        <label htmlFor={id} className="grid flex-1 gap-1">
          Also accept for everyone (except your own answer)
          <input
            id={id}
            value={extra}
            maxLength={200}
            onChange={(e) => setExtra(e.target.value)}
            className="min-w-0 rounded-lg border-2 border-line bg-background p-3"
          />
        </label>
        <Button type="submit" variant="outline">
          Accept answer
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {voided ? (
          <>
            <p className="w-full">This question is void: nobody scores for it.</p>
            <Button
              variant="outline"
              onClick={() =>
                void send({ action: 'override', position, change: { voided: false } }).then(
                  focusMarking,
                )
              }
            >
              Restore question {position + 1}
            </Button>
          </>
        ) : locked ? (
          <p className="w-full text-subtle">
            The other teams are voting on your answer, so this question can’t be voided.
          </p>
        ) : voiding.confirming ? (
          <>
            <Button
              id={voiding.confirmId}
              onClick={() =>
                void send({ action: 'override', position, change: { voided: true } }).then(
                  focusMarking,
                )
              }
            >
              Void question {position + 1} for everyone
            </Button>
            <Button variant="outline" onClick={voiding.cancel}>
              Keep it
            </Button>
          </>
        ) : (
          <Button id={voiding.triggerId} variant="outline" onClick={voiding.start}>
            Void question
          </Button>
        )}
      </div>
    </details>
  )
}

// Announce the vote count and opening or closing, never the ticking seconds.
function BallotStatus({
  ballot,
  now,
  send,
}: {
  ballot: Review['ballots'][number]
  now: number
  send: Send
}) {
  return (
    <div className="grid gap-2 rounded-xl border border-line p-3">
      <p role="status">
        The other teams are voting on your answer to question {ballot.position + 1}: {ballot.voted}{' '}
        of {ballot.eligible} voted.{ballot.open ? '' : ' Voting has closed.'}
      </p>
      {ballot.open && (
        <>
          <p aria-hidden className="text-sm text-subtle">
            {secondsLeft(ballot.closesAt, now)} seconds left
          </p>
          {ballot.extendable ? (
            <Button
              variant="outline"
              className="w-fit"
              onClick={() => void send({ action: 'ballot', position: ballot.position })}
            >
              Give them 30 more seconds
            </Button>
          ) : (
            <p className="text-sm text-subtle">No more extensions are available.</p>
          )}
        </>
      )}
    </div>
  )
}

export function HostReview({ game, host, send }: { game: GameView; host: Host; send: Send }) {
  const now = useServerClock(game.now)
  const review = host.review
  if (!review || game.stage !== 'locked' || !game.reveals.length) return null
  const ruleOn = (position: number, group: string, correct: boolean) =>
    void send({ action: 'rule', position, group, correct }).then(focusMarking)
  return (
    <section aria-labelledby="review-heading" className="grid gap-4">
      <h2 id="review-heading" tabIndex={-1} className="font-display text-2xl font-bold">
        Marking
      </h2>
      {review.groups.length === 0 ? (
        <p className="text-subtle">No answers need a ruling.</p>
      ) : (
        <ul className="grid gap-3">
          {review.groups.map((g) => (
            <li
              key={`${g.position}-${g.group}`}
              className="grid gap-2 rounded-xl border border-line p-3"
            >
              <p className="label text-secondary">
                Question {g.position + 1} · {g.count === 1 ? 'one team' : `${g.count} teams`}
              </p>
              <p>
                Answer given: <strong>{g.submission}</strong>
              </p>
              <p className="text-subtle">Correct answer: {g.answer}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => ruleOn(g.position, g.group, true)}>
                  Accept “{g.submission}”
                </Button>
                <Button variant="outline" onClick={() => ruleOn(g.position, g.group, false)}>
                  Reject “{g.submission}”
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {review.ballots.map((b) => (
        <BallotStatus key={b.position} ballot={b} now={now} send={send} />
      ))}
      {game.reveals.map((r) => (
        <Adjust
          key={r.position}
          position={r.position}
          voided={review.voided.includes(r.position)}
          locked={review.ballots.some((b) => b.position === r.position)}
          send={send}
        />
      ))}
    </section>
  )
}

export function RoundTable({ game, view }: { game: GameView; view: OpenLobby }) {
  const scores = game.host?.scores
  if (!scores) return null
  const names = new Map(view.teams.map((t) => [t.id, `${t.emoji} ${t.name}`]))
  const rows = [...scores].sort((a, b) => b.total - a.total)
  return (
    <table className="w-full text-left">
      <caption className="label mb-2 text-left text-secondary">
        Round {game.round + 1} results
      </caption>
      <thead className="label text-subtle">
        <tr>
          <th scope="col">Team</th>
          <th scope="col">Round</th>
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => {
          const round = s.rounds.find((r) => r.round === game.round)
          return (
            <tr key={s.teamId} className="border-t border-line">
              <td className="py-2 pr-2">{names.get(s.teamId) ?? 'Team'}</td>
              <td className="py-2 font-mono tabular-nums">
                {round ? round.total : '–'}
                {round && round.bonus > 0 ? ' (joker)' : ''}
              </td>
              <td className="py-2 font-mono tabular-nums">{s.total}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function EndEarly({ game, send }: { game: GameView; send: Send }) {
  const ending = useConfirm()
  if (game.finished) return null
  const started = game.stage !== 'intro' || game.visible > 0
  const open = started && game.stage !== 'results'
  const completed = game.stage === 'results' ? game.round + 1 : game.round
  return ending.confirming ? (
    <div className="grid gap-2 rounded-xl border border-line p-3">
      <p>
        End the quiz after {completed} of {game.rounds} completed rounds? If any team hasn’t used
        its joker, all joker bonuses are removed.
      </p>
      <div className="flex flex-wrap gap-2">
        {open && (
          <Button
            id={ending.confirmId}
            onClick={() =>
              void send({ action: 'play', command: 'end', discard: false, expect: game.version })
            }
          >
            Mark this round, then finish
          </Button>
        )}
        <Button
          id={open ? undefined : ending.confirmId}
          variant="outline"
          onClick={() =>
            void send({ action: 'play', command: 'end', discard: open, expect: game.version })
          }
        >
          {open ? 'Discard this round and finish now' : 'Finish now'}
        </Button>
        <Button variant="outline" onClick={ending.cancel}>
          Keep playing
        </Button>
      </div>
    </div>
  ) : (
    <Button id={ending.triggerId} variant="outline" onClick={ending.start}>
      End quiz early
    </Button>
  )
}
