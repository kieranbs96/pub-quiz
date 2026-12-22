'use client'

import type { GameView } from '@/src/play/view'
import type { RoomCommandInput } from '@/src/rooms/client'
import type { OpenLobby } from '@/src/rooms/view'
import { HostControls } from '../lobby/own-team'
import { Roster } from '../lobby/roster'
import { Standings } from '../display/standings'
import { AnswerSheet } from './answer-sheet'
import { Ballots, JokerPicker, OwnScore, Reveals } from './marking'
import { HostPlay } from './host-play'
import { StageBanner } from './stage-banner'

type Send = (command: RoomCommandInput) => Promise<{ error?: string }>

function QuizmasterView({ game }: { game: GameView }) {
  if (!game.questions.length)
    return <p className="text-subtle">Release a question when everyone is ready.</p>
  return (
    <ol className="grid gap-3">
      {game.questions.map((q) => (
        <li key={q.position} className="rounded-2xl border border-line bg-surface p-4">
          <p className="label text-secondary">Question {q.position + 1}</p>
          <p className="question">{q.prompt}</p>
        </li>
      ))}
    </ol>
  )
}

export function PlayArea({
  view,
  game,
  send,
  refresh,
  close,
}: {
  view: OpenLobby
  game: GameView
  send: Send
  refresh: () => void
  close: () => void
}) {
  const host = view.you.canManage
  return (
    <div className="grid min-w-0 items-start gap-9 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid min-w-0 gap-6">
        <StageBanner game={game} />
        <OwnScore game={game} />
        {game.standings && (
          <Standings
            rows={game.standings}
            teams={view.teams}
            title={game.stage === 'results' ? `After round ${game.round + 1}` : 'Standings'}
            latest={game.stage === 'results' ? 'Round' : 'Last round'}
            compact
          />
        )}
        <Ballots game={game} send={send} />
        {game.stage === 'locked' || game.stage === 'results' ? (
          <Reveals game={game} />
        ) : game.sheet ? (
          <AnswerSheet game={game} sheet={game.sheet} send={send} refresh={refresh} />
        ) : host ? (
          <QuizmasterView game={game} />
        ) : (
          <p className="text-subtle">You’re watching this quiz.</p>
        )}
      </div>
      <div className="grid min-w-0 gap-8">
        <JokerPicker game={game} send={send} />
        {host && <HostPlay game={game} view={view} send={send} />}
        {host && <HostControls view={view} send={send} close={close} title="Room" />}
        <Roster view={view} />
      </div>
    </div>
  )
}
