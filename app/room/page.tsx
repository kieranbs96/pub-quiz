'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { AppearanceAction } from '@/components/home-actions'
import { OwnTeam, HostControls } from '@/components/lobby/own-team'
import { ReactionBar, ReactionStream, type QuickReaction } from '@/components/lobby/reactions'
import { QrCode, RoomCode, groupCode, inviteLink } from '@/components/lobby/room-code'
import { Roster } from '@/components/lobby/roster'
import { useLobby, type Connection } from '@/components/lobby/use-lobby'
import { DisplayScreen } from '@/components/display/display-screen'
import { FinaleView } from '@/components/finale/finale'
import { PlayArea } from '@/components/play/play-area'
import { Button } from '@/components/ui/button'
import type { OpenLobby } from '@/src/rooms/view'

const endings = {
  removed: 'Your team isn’t in this room. The host removed it or didn’t admit it.',
  closed: 'This room has closed.',
  none: 'You’re not in a room on this device.',
}

function Ended({ reason }: { reason: keyof typeof endings }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // The lobby disappeared under the user: move focus so the change is announced.
  useEffect(() => heading.current?.focus(), [])
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-6 px-[5%]">
      <h1 ref={heading} tabIndex={-1} className="font-display text-5xl font-extrabold">
        {endings[reason]}
      </h1>
      <Link className="action w-fit" href="/">
        Back to the homepage
      </Link>
    </main>
  )
}

function ConnectionNote({ connection }: { connection: Connection }) {
  if (connection === 'live') return <p className="label text-(--success)">Live</p>
  return (
    <p className="label text-subtle">
      {connection === 'connecting' ? 'Connecting…' : 'Checking for updates every few seconds'}
    </p>
  )
}

function Rounds({ view }: { view: OpenLobby }) {
  return (
    <section aria-labelledby="rounds-heading" className="grid gap-2">
      <h2 id="rounds-heading" className="label text-secondary">
        Coming up · {view.rounds.length} rounds
      </h2>
      <ol className="flex flex-wrap gap-2">
        {view.rounds.map((category, index) => (
          <li key={index} className="rounded-full border border-line px-3 py-1">
            {index + 1}. {category}
          </li>
        ))}
      </ol>
      {view.rehearsal && (
        <p className="text-subtle">Development rehearsal using unreviewed draft questions.</p>
      )}
    </section>
  )
}

function Display({ view, lobby }: { view: OpenLobby; lobby: ReturnType<typeof useLobby> }) {
  // Once a quiz has started, the screen follows the host's presentation instead of the lobby.
  if (view.game) return <DisplayScreen game={view.game} view={view} reactions={lobby.reactions} />
  return (
    <main data-display="" className="grid min-h-dvh gap-10 px-[5%] py-10">
      <div className="grid items-center gap-10 lg:grid-cols-[auto_1fr]">
        {view.invite && (
          <div className="w-64">
            <QrCode text={inviteLink(view.invite)} label="QR code to join this room" />
          </div>
        )}
        <div className="grid gap-3">
          <h1 className="label text-2xl! text-secondary">Join with code</h1>
          <p className="font-mono text-[clamp(4rem,12vw,10rem)] leading-none font-semibold tracking-widest tabular-nums">
            {groupCode(view.code)}
          </p>
          <p className="text-2xl text-subtle">
            {view.entry === 'locked'
              ? 'Entry is locked.'
              : view.hostAway
                ? 'Waiting for the host to reconnect…'
                : 'Waiting for the host to start.'}
          </p>
        </div>
      </div>
      <Roster view={view} large />
      <ReactionStream reactions={lobby.reactions} teams={view.teams} large />
    </main>
  )
}

export default function RoomPage() {
  const router = useRouter()
  const lobby = useLobby()
  const { view, error, commandError, announcement, connection, send, refresh } = lobby
  if (view === undefined)
    return (
      <main className="grid min-h-dvh place-content-center">
        <p role="status">{error || 'Loading room…'}</p>
      </main>
    )
  if (view === null) return <Ended reason="none" />
  if (view.status !== 'open') return <Ended reason={view.status} />
  if (view.you.role === 'display') return <Display view={view} lobby={lobby} />
  const host = view.you.canManage
  const playing = view.game && !view.game.finished ? view.game : null
  const closeRoom = () =>
    void send({ action: 'close' }).then((r) => {
      if (!r.error) router.push('/setup')
    })
  const leave = () =>
    void send({ action: 'leave' }).then((r) => {
      if (!r.error) router.push('/')
    })
  const react = (emoji: QuickReaction) =>
    void send({ action: 'react', emoji }).then((result) => {
      if (!result.error && connection !== 'live' && view.you.teamId)
        lobby.addReaction(view.you.teamId, emoji)
    })
  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-[5%] py-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <Link className="flex min-h-12 items-center gap-2 font-display text-2xl font-bold" href="/">
          <ArrowLeft aria-hidden />
          Pub Quiz
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <ConnectionNote connection={connection} />
          <AppearanceAction />
        </div>
      </header>
      <h1 className="mb-8 font-display text-5xl font-extrabold tracking-tight sm:text-7xl">
        {view.you.pending
          ? 'Almost in'
          : view.game?.finished && view.game.finale
            ? 'Results'
            : playing
              ? 'Quiz'
              : 'Lobby'}
      </h1>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      <div className="my-6 empty:my-0">
        {(commandError || error) && (
          <p role="alert" className="rounded-lg border border-line p-4 text-accent">
            {commandError || error}
          </p>
        )}
        {!host && view.hostAway && (
          <p role="status" className="rounded-lg border border-line p-4">
            Waiting for the host to reconnect… You can stay here or leave at any time.
          </p>
        )}
      </div>
      {view.you.pending ? (
        <section className="grid max-w-xl gap-4">
          <p className="text-lg">
            The quiz has started. The host will let your team in shortly; you’ll join with zero
            points and can answer any question still open in this round.
          </p>
          <Button variant="outline" className="w-fit" onClick={leave}>
            Cancel and leave
          </Button>
        </section>
      ) : view.game?.finished && view.game.finale ? (
        <div className="grid min-w-0 items-start gap-9 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <FinaleView game={view.game} view={view} send={send} />
          {host && <HostControls view={view} send={send} close={closeRoom} title="Room" />}
        </div>
      ) : playing ? (
        <PlayArea
          view={view}
          game={playing}
          send={send}
          refresh={() => void refresh()}
          close={closeRoom}
        />
      ) : (
        <div className="grid min-w-0 items-start gap-9 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="grid min-w-0 gap-8">
            <RoomCode code={view.code} invite={view.invite} />
            <Rounds view={view} />
          </div>
          <div className="grid min-w-0 gap-8">
            {view.you.teamId && (
              <OwnTeam view={view} send={send} leave={host ? undefined : leave} />
            )}
            {host && <HostControls view={view} send={send} close={closeRoom} />}
            <Roster
              view={view}
              remove={
                host
                  ? (teamId) =>
                      void send({ action: 'remove', teamId }).then((r) => {
                        // The focused row has gone; continue from the roster heading.
                        if (!r.error) document.getElementById('teams-heading')?.focus()
                      })
                  : undefined
              }
            />
            {view.you.teamId && (
              <>
                <ReactionBar send={react} disabled={false} />
                <ReactionStream reactions={lobby.reactions} teams={view.teams} />
              </>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
