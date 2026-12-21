'use client'

import { Check, Clock, Crown, WifiOff, X } from 'lucide-react'
import type { OpenLobby } from '@/src/rooms/view'
import { Button } from '../ui/button'
import { swatches } from './team-form'
import { useConfirm } from './use-confirm'

type Team = OpenLobby['teams'][number]

function Status({ team }: { team: Team }) {
  if (!team.connected)
    return (
      <span className="inline-flex items-center gap-1 text-subtle">
        <WifiOff size={16} aria-hidden /> Disconnected
      </span>
    )
  return team.ready ? (
    <span className="inline-flex items-center gap-1 text-(--success)">
      <Check size={16} aria-hidden /> Ready
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-subtle">
      <Clock size={16} aria-hidden /> Not ready
    </span>
  )
}

function RemoveButton({ team, remove }: { team: Team; remove: (id: string) => void }) {
  const { confirming, start, cancel, triggerId, confirmId } = useConfirm()
  return confirming ? (
    <span className="flex flex-wrap gap-2">
      <Button id={confirmId} onClick={() => remove(team.id)}>
        Remove {team.name}
      </Button>
      <Button variant="outline" onClick={cancel}>
        Keep
      </Button>
    </span>
  ) : (
    <Button id={triggerId} variant="outline" aria-label={`Remove ${team.name}`} onClick={start}>
      <X size={16} aria-hidden />
      Remove
    </Button>
  )
}

export function Roster({
  view,
  large = false,
  remove,
}: {
  view: OpenLobby
  large?: boolean
  remove?: ((id: string) => void) | undefined
}) {
  const { teams, capacity, you } = view
  return (
    <section aria-labelledby="teams-heading" className="grid min-w-0 gap-4">
      <h2
        id="teams-heading"
        tabIndex={-1}
        className={large ? 'label text-2xl!' : 'label text-secondary'}
      >
        Teams · {capacity.teams}/{capacity.max} · {capacity.ready} ready
      </h2>
      {teams.length === 0 ? (
        <p className="text-subtle">No teams yet. Share the code to get started.</p>
      ) : (
        <ul className={`grid gap-3 ${large ? 'sm:grid-cols-2 xl:grid-cols-3' : ''}`}>
          {teams.map((team) => (
            <li
              key={team.id}
              className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border-2 bg-surface p-3"
              style={{ borderColor: swatches[team.colour as keyof typeof swatches] }}
            >
              <span aria-hidden className={large ? 'text-5xl' : 'text-3xl'}>
                {team.emoji}
              </span>
              <span className="grid min-w-0 flex-1">
                <span
                  className={`font-display font-bold ${large ? 'text-3xl' : 'text-xl'} wrap-anywhere`}
                >
                  {team.name}
                  {team.id === you.teamId && <span className="text-subtle"> (you)</span>}
                </span>
                <span className="flex flex-wrap gap-x-3">
                  {team.host && (
                    <span className="inline-flex items-center gap-1 text-(--highlight)">
                      <Crown size={16} aria-hidden /> Host
                    </span>
                  )}
                  <Status team={team} />
                </span>
              </span>
              {remove && !team.host && <RemoveButton team={team} remove={remove} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
