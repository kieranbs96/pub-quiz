'use client'

import type { GameView } from '@/src/play/view'
import type { OpenLobby } from '@/src/rooms/view'
import type { Reaction } from '../lobby/use-lobby'
import { QrCode, groupCode, inviteLink } from '../lobby/room-code'
import { ReactionStream } from '../lobby/reactions'
import { StageBanner } from '../play/stage-banner'
import { FinaleView } from '../finale/finale'
import { Standings } from './standings'

type Shown = NonNullable<GameView['display']>

// A TV cannot scroll: longer text steps down in size so it still fits a 16:9 screen.
function fit(text: string, crowded = false) {
  if (text.length > 300 || (crowded && text.length > 140)) return 'text-[clamp(1.25rem,2vw,3.5rem)]'
  if (text.length > 140 || crowded) return 'text-[clamp(1.5rem,2.6vw,4.5rem)]'
  return 'text-[clamp(2rem,4vw,7rem)]'
}
const body = 'text-[clamp(1.25rem,1.8vw,3.25rem)]'
const label = 'label text-[clamp(1rem,1.4vw,2.5rem)]! text-secondary'

function Question({ item, game }: { item: NonNullable<Shown['current']>; game: GameView }) {
  const options =
    item.type === 'true_false' ? ['True', 'False'] : 'options' in item ? item.options : []
  return (
    <section aria-labelledby="tv-question" className="grid gap-[3vh]">
      <p className={label}>
        Question {item.position + 1} of {game.count}
      </p>
      <h2
        id="tv-question"
        className={`max-w-[34ch] leading-tight font-semibold ${fit(item.prompt)}`}
      >
        {item.prompt}
      </h2>
      {options.length > 0 && (
        <ul className="grid max-w-[80vw] gap-[1.5vh] sm:grid-cols-2">
          {options.map((option, i) => (
            <li key={option} className={`choice ${body}`}>
              <span aria-hidden className="font-mono text-subtle">
                {String.fromCharCode(65 + i)}
              </span>
              {option}
            </li>
          ))}
        </ul>
      )}
      {item.type === 'numerical' && 'unit' in item && (
        <p className={`${body} text-subtle`}>
          Answer in {item.unit}
          {(item.tolerance ?? 0) > 0 ? `. Within ${item.tolerance} ${item.unit} scores.` : '.'}
        </p>
      )}
    </section>
  )
}

function Reveals({ reveals }: { reveals: Shown['reveals'] }) {
  const latest = reveals.at(-1)
  if (!latest) return null
  const earlier = reveals.slice(0, -1)
  // With earlier answers on screen too, the newest steps down so a full round still fits.
  const crowded = earlier.length > 0
  const small = 'text-[clamp(0.9rem,1.25vw,2.25rem)]'
  return (
    <section aria-labelledby="tv-reveal" className="grid gap-[2vh]">
      <p className="sr-only" role="status" aria-live="polite">
        Question {latest.position + 1}: {latest.answer}
      </p>
      <p className={label}>Question {latest.position + 1}</p>
      <h2
        id="tv-reveal"
        className={`max-w-[44ch] leading-tight font-semibold ${fit(latest.prompt, crowded)}`}
      >
        {latest.prompt}
      </h2>
      <p
        className={`font-display leading-none font-extrabold text-(--success) ${crowded ? 'text-[clamp(1.75rem,3vw,5.5rem)]' : 'text-[clamp(2.5rem,5vw,9rem)]'}`}
      >
        {latest.answer}
      </p>
      {latest.fact && (
        <p
          className={`max-w-[80ch] text-subtle ${latest.fact.length > 300 || crowded ? small : body}`}
        >
          {latest.fact}
        </p>
      )}
      {latest.percent !== null && (
        <p className={crowded ? small : body}>
          {latest.percent}% of teams got this right{latest.provisional ? ' so far' : ''}
        </p>
      )}
      {earlier.length > 0 && (
        <ol
          aria-label="Earlier answers"
          className={`grid grid-cols-3 gap-x-[3vw] gap-y-[0.4vh] border-t border-line pt-[1.5vh] text-subtle ${small}`}
        >
          {earlier.map((r) => (
            <li key={r.position}>
              {r.position + 1}. <strong className="text-(--foreground)">{r.answer}</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function Body({ game, view }: { game: GameView; view: OpenLobby }) {
  const shown = game.display
  const text = `${body} text-subtle`
  if (!shown) return null
  if (game.finished && game.finale)
    return <FinaleView game={game} view={view} send={async () => ({})} large />
  if (game.finished)
    return shown.standings ? (
      <Standings
        rows={game.standings ?? shown.standings}
        teams={view.teams}
        title="Final results"
        latest="Last round"
      />
    ) : (
      <p className={text}>The quiz has finished.</p>
    )
  if (game.stage === 'results')
    return shown.standings ? (
      <Standings
        rows={game.standings ?? shown.standings}
        teams={view.teams}
        title={`After round ${game.round + 1}`}
        latest="Round"
      />
    ) : (
      <p className={text}>Round {game.round + 1} is marked. Standings are revealed at the end.</p>
    )
  if (shown.reveals.length) return <Reveals reveals={shown.reveals} />
  if (shown.current) return <Question item={shown.current} game={game} />
  if (game.stage === 'locked')
    return <p className={text}>Answers are in. The host will reveal them shortly.</p>
  return <p className={text}>The host will release the first question shortly.</p>
}

// The shared screen: follows the host, never a player, and shows nothing private.
export function DisplayScreen({
  game,
  view,
  reactions,
}: {
  game: GameView
  view: OpenLobby
  reactions: Reaction[]
}) {
  const sidebar = game.display?.standings && game.stage !== 'results' && !game.finished
  return (
    <main
      data-display=""
      className="grid h-dvh content-start gap-[3vh] overflow-hidden px-[4vw] py-[4vh]"
    >
      <h1 className="sr-only">Pub Quiz shared display</h1>
      <div className="flex items-start justify-between gap-[3vw]">
        <StageBanner game={game} large />
        {view.entry === 'open' && (
          <div className="flex items-center gap-[1.5vw] text-right">
            <p className={`${body} text-subtle`}>
              Join with code
              <span className="block font-mono text-[clamp(2rem,3.5vw,6rem)] font-semibold tracking-wider text-(--foreground) tabular-nums">
                {groupCode(view.code)}
              </span>
            </p>
            {view.invite && (
              <div className="w-[clamp(6rem,9vw,16rem)]">
                <QrCode text={inviteLink(view.invite)} label="QR code to join this room" />
              </div>
            )}
          </div>
        )}
      </div>
      <div className={sidebar ? 'grid items-start gap-[3vw] lg:grid-cols-[2fr_1fr]' : 'grid'}>
        <Body game={game} view={view} />
        {sidebar && game.display?.standings && (
          <Standings
            rows={game.standings ?? game.display.standings}
            teams={view.teams}
            title="Standings"
            latest="Last round"
            compact
          />
        )}
      </div>
      <ReactionStream reactions={reactions} teams={view.teams} large />
    </main>
  )
}
