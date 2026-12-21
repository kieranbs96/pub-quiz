'use client'

import { Flag } from 'lucide-react'
import type { GameView } from '@/src/play/view'
import type { RoomCommandInput } from '@/src/rooms/client'
import { Button } from '../ui/button'
import { QuestionCard } from './question-card'
import { secondsLeft, useServerClock } from './stage-banner'
import { useAnswers } from './use-answers'

type Sheet = NonNullable<GameView['sheet']>

export function AnswerSheet({
  game,
  sheet,
  send,
  refresh,
}: {
  game: GameView
  sheet: Sheet
  send: (command: RoomCommandInput) => Promise<{ error?: string }>
  refresh: () => void
}) {
  const { entries, edit, flush } = useAnswers(game, sheet, refresh)
  const now = useServerClock(game.now)
  const left = secondsLeft(game.countdownEndsAt, now)
  // Read-only as soon as the round closes; pending saves still flush during the grace period.
  const editable = game.accepting && game.stage === 'answering' && left !== 0
  const notSaved = Object.entries(entries)
    .filter(([, entry]) => entry.status === 'rejected')
    .map(([position]) => Number(position) + 1)
  if (game.stage === 'intro' || !game.questions.length)
    return <p className="text-subtle">Questions will appear here as the host releases them.</p>
  return (
    <section aria-labelledby="sheet-heading" className="grid gap-5">
      <h2 id="sheet-heading" className="sr-only">
        Your answer sheet
      </h2>
      <p className="sr-only" role="status" aria-live="polite">
        {notSaved.length
          ? `Not saved: question${notSaved.length > 1 ? 's' : ''} ${notSaved.join(', ')}.`
          : ''}
      </p>
      <ol className="grid gap-5">
        {game.questions.map((item) => (
          <li key={`${game.sequence}-${game.round}-${item.position}`}>
            <QuestionCard
              item={item}
              entry={entries[item.position]}
              disabled={!editable}
              latest={item.position === game.visible - 1}
              edit={edit}
            />
          </li>
        ))}
      </ol>
      {game.stage === 'answering' && (
        <div className="grid gap-2">
          <Button
            aria-pressed={sheet.finished}
            disabled={!editable}
            className="w-fit"
            onClick={() => {
              flush()
              void send({ action: 'finish', finished: !sheet.finished })
            }}
          >
            <Flag size={18} aria-hidden className={sheet.finished ? '' : 'opacity-40'} />
            Finish round
          </Button>
          <p className="text-subtle">
            {sheet.finished
              ? 'The host knows you’ve finished. You can still change answers until the round closes.'
              : 'Tell the host you’re done. Saved answers count either way.'}
          </p>
        </div>
      )}
    </section>
  )
}
