'use client'

import { Check, Pause, Play, Timer, X } from 'lucide-react'
import type { GameView } from '@/src/play/view'
import type { RoomCommandInput } from '@/src/rooms/client'
import type { OpenLobby } from '@/src/rooms/view'
import { Button } from '../ui/button'
import { useConfirm } from '../lobby/use-confirm'
import { EndEarly, HostReview, RoundTable } from './host-review'
import { secondsLeft, useServerClock } from './stage-banner'

type Send = (command: RoomCommandInput) => Promise<{ error?: string }>
type Host = NonNullable<GameView['host']>
type PlayCommand = Extract<RoomCommandInput, { action: 'play' }>['command']

function CloseRound({
  game,
  host,
  play,
}: {
  game: GameView
  host: Host
  play: (c: PlayCommand) => void
}) {
  const closing = useConfirm()
  const missing = host.progress.filter((p) => p.answered < game.visible).length
  // Q87: polling devices may learn of an instant close late; prefer the countdown for them.
  const warn = missing > 0 || host.polling > 0
  if (!warn)
    return (
      <Button variant="outline" onClick={() => play('close')}>
        Close round now
      </Button>
    )
  return closing.confirming ? (
    <div className="grid w-full gap-2 rounded-xl border border-line p-3">
      {missing > 0 && (
        <p>{missing === 1 ? 'One team has' : `${missing} teams have`} unanswered questions.</p>
      )}
      {host.polling > 0 && (
        <p>
          {host.polling === 1 ? 'One team is' : `${host.polling} teams are`} on a slow connection. A
          30-second countdown gives their answers time to arrive.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button id={closing.confirmId} onClick={() => play('countdown')}>
          Start 30-second countdown
        </Button>
        <Button variant="outline" onClick={() => play('close')}>
          Close now anyway
        </Button>
        <Button variant="outline" onClick={closing.cancel}>
          Keep open
        </Button>
      </div>
    </div>
  ) : (
    <Button id={closing.triggerId} variant="outline" onClick={closing.start}>
      Close round now
    </Button>
  )
}

function Controls({
  game,
  host,
  play,
}: {
  game: GameView
  host: Host
  play: (c: PlayCommand) => void
}) {
  const now = useServerClock(game.now)
  const left = secondsLeft(game.countdownEndsAt, now)
  if (game.paused)
    return (
      <Button onClick={() => play('resume')}>
        <Play size={18} aria-hidden />
        Resume quiz
      </Button>
    )
  if (game.stage === 'finalising') return <p role="status">Finalising answers…</p>
  if (game.stage === 'locked') {
    const pending = host.review?.pending ?? false
    return (
      <>
        {game.revealed < game.visible && (
          <>
            <Button onClick={() => play('reveal')}>Reveal answer {game.revealed + 1}</Button>
            <Button variant="outline" onClick={() => play('revealAll')}>
              Reveal all answers
            </Button>
          </>
        )}
        {game.revealed >= game.visible && (
          <Button
            disabled={pending}
            aria-describedby={pending ? 'results-blocked' : undefined}
            onClick={() => play('results')}
          >
            Show round results
          </Button>
        )}
        {game.revealed >= game.visible && pending && (
          <p id="results-blocked" className="w-full text-subtle">
            Rule on every answer under review, or wait for the vote, first.
          </p>
        )}
      </>
    )
  }
  if (game.stage === 'results')
    return (
      <Button onClick={() => play('next')}>
        {game.round < game.lastRound ? `Start round ${game.round + 2}` : 'Finish quiz'}
      </Button>
    )
  const more = game.visible < game.count
  return (
    <>
      {more && (
        <Button onClick={() => play('present')}>
          {game.visible === 0 ? 'Release first question' : `Release question ${game.visible + 1}`}
        </Button>
      )}
      {game.stage === 'answering' && left === null && (
        <>
          <Button variant="outline" onClick={() => play('countdown')}>
            <Timer size={18} aria-hidden />
            30-second last call
          </Button>
          <CloseRound game={game} host={host} play={play} />
        </>
      )}
      {left !== null && (
        <>
          <Button variant="outline" onClick={() => play('extend')}>
            Add 30 seconds
          </Button>
          <Button variant="outline" onClick={() => play('cancel')}>
            Cancel countdown
          </Button>
        </>
      )}
      <Button variant="outline" onClick={() => play('pause')}>
        <Pause size={18} aria-hidden />
        Pause
      </Button>
    </>
  )
}

// Late arrivals waiting for the host, during or after a quiz.
export function Admissions({ admissions, send }: { admissions: Host['admissions']; send: Send }) {
  if (!admissions.length) return null
  return (
    <div className="grid gap-2">
      <h3 className="font-semibold">Waiting to join</h3>
      <ul className="grid gap-2">
        {admissions.map((team) => (
          <li key={team.teamId} className="flex flex-wrap items-center gap-2">
            <span className="flex-1">
              {team.emoji} {team.name}
            </span>
            <Button
              onClick={() => void send({ action: 'admit', teamId: team.teamId, accept: true })}
            >
              Admit {team.name}
            </Button>
            <Button
              variant="outline"
              aria-label={`Decline ${team.name}`}
              onClick={() => void send({ action: 'admit', teamId: team.teamId, accept: false })}
            >
              <X size={16} aria-hidden />
              Decline
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function HostPlay({ game, view, send }: { game: GameView; view: OpenLobby; send: Send }) {
  const host = game.host
  if (!host) return null
  // Controls swap as the round moves on; if the focused button vanished, keep focus nearby.
  const play = (command: PlayCommand) =>
    void send({ action: 'play', command, expect: game.version }).then(() => {
      if (document.activeElement === document.body) document.getElementById('host-play')?.focus()
    })
  const names = new Map(view.teams.map((t) => [t.id, `${t.emoji} ${t.name}`]))
  return (
    <section
      aria-labelledby="host-play"
      className="grid min-w-0 gap-5 rounded-2xl border border-line p-4"
    >
      <h2 id="host-play" tabIndex={-1} className="label text-secondary">
        Host controls
      </h2>
      <div className="flex flex-wrap gap-3">
        <Controls game={game} host={host} play={play} />
      </div>
      {game.stage === 'intro' && host.jokers.length > 0 && (
        <p className="text-subtle">
          Jokers decided: {host.jokers.filter((j) => j.decided).length} of {host.jokers.length}{' '}
          teams. Choices stay private until results.
        </p>
      )}
      <HostReview game={game} host={host} send={send} />
      <RoundTable game={game} view={view} />
      <EndEarly game={game} send={send} />
      <Admissions admissions={host.admissions} send={send} />
      {(game.stage === 'answering' || game.stage === 'finalising') && (
        <table className="w-full text-left">
          <caption className="sr-only">Progress this round. Answers stay private.</caption>
          <thead className="label text-subtle">
            <tr>
              <th scope="col">Team</th>
              <th scope="col">Answered</th>
              <th scope="col">Finished</th>
            </tr>
          </thead>
          <tbody>
            {host.progress.map((row) => (
              <tr key={row.teamId} className="border-t border-line">
                <td className="py-2 pr-2">{names.get(row.teamId) ?? 'Team'}</td>
                <td className="py-2 font-mono tabular-nums">
                  {row.answered}/{game.visible}
                </td>
                <td className="py-2">
                  {row.finished ? (
                    <span className="inline-flex items-center gap-1 text-(--success)">
                      <Check size={16} aria-hidden /> Finished
                    </span>
                  ) : (
                    <span className="text-subtle">Not yet</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {host.polling > 0 && (
        <p className="text-subtle">
          {host.polling === 1 ? 'One team is' : `${host.polling} teams are`} on a slow connection.
        </p>
      )}
      {host.key && (
        <details>
          <summary className="min-h-12 cursor-pointer py-3 font-semibold">
            Answer key (private)
          </summary>
          <ol className="grid gap-2">
            {host.key.map((row) => (
              <li key={row.position}>
                {row.position + 1}. {row.prompt}{' '}
                <strong className="text-secondary">{row.answer}</strong>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}
