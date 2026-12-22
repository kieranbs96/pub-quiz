'use client'

import { useEffect, useState } from 'react'
import { Pause, Timer } from 'lucide-react'
import type { GameView } from '@/src/play/view'

// Server time, corrected for this device's clock. Display only: the server enforces deadlines.
export function useServerClock(serverNow: string) {
  const [offset, setOffset] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync to each fresh server reading
    setOffset(Date.parse(serverNow) - Date.now())
  }, [serverNow])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  return now + offset
}

export function secondsLeft(deadline: string | null, now: number) {
  return deadline ? Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000)) : null
}

function status(game: GameView, left: number | null) {
  if (game.finished) return 'This quiz has finished.'
  if (game.paused === 'host') return 'Waiting for the host to reconnect…'
  if (game.paused) return 'The host has paused the quiz.'
  if (game.stage === 'intro') return 'Get ready. The host will release the first question.'
  if (game.stage === 'finalising') return 'Finalising answers…'
  if (game.stage === 'locked')
    return game.revealed
      ? `${game.revealed} of ${game.visible} answers revealed`
      : 'Answers are locked. Marking comes next.'
  if (game.stage === 'results') return 'Round results'
  if (left !== null) return left > 0 ? `Last call: ${left} seconds left` : 'Finalising answers…'
  return `${game.visible} of ${game.count} questions released`
}

// Announce stage changes, the real time left when a countdown starts or changes, and the final
// ten seconds. Never every tick.
function useAnnouncement(game: GameView, left: number | null) {
  const [started, setStarted] = useState({ deadline: game.countdownEndsAt, text: '' })
  if (started.deadline !== game.countdownEndsAt)
    setStarted({
      deadline: game.countdownEndsAt,
      text: left === null ? '' : `Last call: ${left} seconds left.`,
    })
  if (game.paused || game.finished || game.stage !== 'answering' || left === null)
    return status(game, left)
  if (left === 0) return 'Finalising answers…'
  if (left <= 10) return 'Ten seconds left.'
  return started.text || `Last call: ${left} seconds left.`
}

export function StageBanner({ game, large = false }: { game: GameView; large?: boolean }) {
  const now = useServerClock(game.now)
  const left = secondsLeft(game.countdownEndsAt, now)
  const spoken = useAnnouncement(game, left)
  return (
    <section aria-labelledby="round-heading" className="grid gap-2">
      <p
        className={
          large ? 'label text-[clamp(1rem,1.4vw,2.5rem)]! text-secondary' : 'label text-secondary'
        }
      >
        Round {game.round + 1} of {game.rounds}
      </p>
      <h2
        id="round-heading"
        className={`font-display font-bold ${large ? 'text-[clamp(2.25rem,4vw,7rem)]' : 'text-4xl'}`}
      >
        {game.category}
      </h2>
      <p
        className={`flex items-center gap-2 font-medium ${large ? 'text-[clamp(1.5rem,2.2vw,4rem)]' : 'text-lg'} ${left !== null && left <= 10 ? 'text-(--highlight)' : ''}`}
      >
        {game.paused ? (
          <Pause size="1em" aria-hidden />
        ) : left !== null ? (
          <Timer size="1em" aria-hidden />
        ) : null}
        <span aria-hidden={left !== null}>{status(game, left)}</span>
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {spoken}
      </p>
    </section>
  )
}
