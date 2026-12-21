'use client'

import { useState } from 'react'
import { Check, Lock, LogOut, Pencil, Play } from 'lucide-react'
import type { TeamIdentity } from '@/src/rooms/identity'
import type { RoomCommandInput } from '@/src/rooms/client'
import type { OpenLobby } from '@/src/rooms/view'
import { Button } from '../ui/button'
import { TeamForm } from './team-form'
import { Admissions } from '../play/host-play'
import { useConfirm } from './use-confirm'

type Send = (command: RoomCommandInput) => Promise<{ error?: string }>

export function OwnTeam({
  view,
  send,
  leave,
}: {
  view: OpenLobby
  send: Send
  leave?: (() => void) | undefined
}) {
  const team = view.teams.find((t) => t.id === view.you.teamId)
  const editing = useConfirm()
  const leaving = useConfirm()
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')
  if (!team) return null
  const identity = { name: team.name, emoji: team.emoji, colour: team.colour } as TeamIdentity
  async function run(command: RoomCommandInput) {
    setPending(true)
    const result = await send(command)
    setPending(false)
    setProblem(result.error ?? '')
    return !result.error
  }
  return (
    <section
      aria-labelledby="own-team"
      className="grid min-w-0 gap-4 rounded-2xl border border-line p-4"
    >
      <h2 id="own-team" className="label text-secondary">
        Your team
      </h2>
      {editing.confirming ? (
        <TeamForm
          initial={identity}
          submitLabel="Save team"
          pending={pending}
          focusName
          error={problem}
          onSubmit={(next) =>
            void run({ action: 'team', team: next }).then((ok) => ok && editing.cancel())
          }
        >
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setProblem('')
              editing.cancel()
            }}
          >
            Cancel
          </Button>
        </TeamForm>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button
            aria-pressed={team.ready}
            disabled={pending}
            onClick={() => void run({ action: 'ready', ready: !team.ready })}
          >
            <Check size={18} aria-hidden className={team.ready ? '' : 'opacity-40'} />
            Ready
          </Button>
          <Button id={editing.triggerId} variant="outline" onClick={editing.start}>
            <Pencil size={18} aria-hidden />
            Edit team
          </Button>
          {leave &&
            (leaving.confirming ? (
              <>
                <Button id={leaving.confirmId} onClick={leave}>
                  Leave room
                </Button>
                <Button variant="outline" onClick={leaving.cancel}>
                  Stay
                </Button>
              </>
            ) : (
              <Button id={leaving.triggerId} variant="outline" onClick={leaving.start}>
                <LogOut size={18} aria-hidden />
                Leave
              </Button>
            ))}
        </div>
      )}
      <p className="text-subtle">
        {team.ready ? 'You’re marked as ready.' : 'Not marked as ready yet.'} Ready tells the host
        you’re set. It doesn’t start the quiz or lock anything.
      </p>
    </section>
  )
}

export function HostControls({
  view,
  send,
  close,
  title = 'Host controls',
}: {
  view: OpenLobby
  send: Send
  close: () => void
  title?: string
}) {
  const closing = useConfirm()
  const locked = view.entry === 'locked'
  return (
    <section
      aria-labelledby="host-controls"
      className="grid min-w-0 gap-4 rounded-2xl border border-line p-4"
    >
      <h2 id="host-controls" className="label text-secondary">
        {title}
      </h2>
      {view.game?.finished && view.game.host && (
        <Admissions admissions={view.game.host.admissions} send={send} />
      )}
      {view.game?.finished && (
        <p role="status">Quiz complete. Marking and results arrive in a later milestone.</p>
      )}
      <div className="flex flex-wrap gap-3">
        {!view.game && (
          <Button
            disabled={view.capacity.teams === 0}
            onClick={() => void send({ action: 'start' })}
          >
            <Play size={18} aria-hidden />
            Start quiz
          </Button>
        )}
        <Button
          variant="outline"
          aria-pressed={locked}
          onClick={() => void send({ action: 'entry', locked: !locked })}
        >
          <Lock size={18} aria-hidden className={locked ? '' : 'opacity-40'} />
          Lock entry
        </Button>
        {closing.confirming ? (
          <>
            <Button id={closing.confirmId} onClick={close}>
              Close room for everyone
            </Button>
            <Button variant="outline" onClick={closing.cancel}>
              Keep open
            </Button>
          </>
        ) : (
          <Button id={closing.triggerId} variant="outline" onClick={closing.start}>
            Close room
          </Button>
        )}
      </div>
      <p className="text-subtle">
        {locked
          ? 'Entry is locked. New teams and displays can’t join; teams already here stay.'
          : 'Anyone with the code or link can join until you lock entry.'}{' '}
        For a TV, open this site on it and choose Join as display.{' '}
        {!view.game &&
          (view.capacity.teams === 0
            ? 'Start becomes available once a team has joined.'
            : 'Once you start, late teams wait for your approval.')}
      </p>
    </section>
  )
}
