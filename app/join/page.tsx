'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft, Tv } from 'lucide-react'
import { AppearanceAction } from '@/components/home-actions'
import { groupCode } from '@/components/lobby/room-code'
import { TeamForm } from '@/components/lobby/team-form'
import { Button } from '@/components/ui/button'
import { joinKey, roomRequest, type RoomCommandInput } from '@/src/rooms/client'
import { parseRoomCode } from '@/src/room-code'

type Via = { code: string } | { invite: string }

// Accept an invitation from the fragment once, then drop it from the address bar and history.
function readSource(): Via | null {
  const hash = window.location.hash.slice(1)
  const invited = /^[\w-]{43}$/.test(hash) ? hash : undefined
  if (invited) window.history.replaceState(null, '', '/join')
  try {
    if (invited) {
      sessionStorage.setItem(joinKey, JSON.stringify({ invite: invited }))
      return { invite: invited }
    }
    const stored: unknown = JSON.parse(sessionStorage.getItem(joinKey) ?? 'null')
    if (stored && typeof stored === 'object') {
      if ('invite' in stored && typeof stored.invite === 'string') return { invite: stored.invite }
      if ('code' in stored) {
        const code = parseRoomCode(stored.code)
        if (code) return { code }
      }
    }
  } catch {
    // Storage unavailable or corrupted: an invitation still works for this page view.
    if (invited) return { invite: invited }
  }
  return null
}

export default function JoinPage() {
  const router = useRouter()
  const [via, setVia] = useState<Via | null>()
  const [room, setRoom] = useState<{ entry: 'open' | 'locked'; full: boolean }>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(true)

  useEffect(() => {
    const source = readSource()
    // Reading browser-only state after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVia(source)
    if (!source) {
      setPending(false)
      return
    }
    void roomRequest({ action: 'lookup', via: source }).then((result) => {
      setPending(false)
      if (result.room) setRoom(result.room)
      else setError(result.error ?? 'That room isn’t open.')
    })
  }, [])

  async function join(member: Extract<RoomCommandInput, { action: 'join' }>['member']) {
    if (!via) return
    setPending(true)
    setError('')
    const result = await roomRequest({ action: 'join', via, member })
    if (result.error) {
      setPending(false)
      setError(result.error)
      document.getElementById('join-feedback')?.focus()
      return
    }
    sessionStorage.removeItem(joinKey)
    router.push('/room')
  }

  const locked = room?.entry === 'locked'
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-[5%] py-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <Link className="flex min-h-12 items-center gap-2 font-display text-2xl font-bold" href="/">
          <ArrowLeft aria-hidden />
          Pub Quiz
        </Link>
        <AppearanceAction />
      </header>
      <h1 className="font-display text-5xl font-extrabold tracking-tight sm:text-7xl">
        Join a quiz
      </h1>
      {via && 'code' in via && (
        <p className="mt-3 font-mono text-2xl tabular-nums">Room {groupCode(via.code)}</p>
      )}
      {via && 'invite' in via && <p className="mt-3 text-subtle">Joining by invitation link.</p>}
      <div id="join-feedback" tabIndex={-1} className="my-6">
        {pending && <p role="status">Checking the room…</p>}
        {error && (
          <p role="alert" className="rounded-lg border border-line p-4 text-accent">
            {error}
          </p>
        )}
        {room?.entry === 'locked' && (
          <p role="alert">The host has locked entry. Ask them to open it again.</p>
        )}
        {room?.full && room.entry === 'open' && (
          <p role="alert">All team places are taken. A TV can still join as a display.</p>
        )}
      </div>
      {via === null && (
        <p>
          Enter a room code on the{' '}
          <Link href="/" className="text-secondary underline">
            homepage
          </Link>{' '}
          or open the invitation link again.
        </p>
      )}
      {room && !locked && (
        <div className="grid gap-10">
          {!room.full && (
            <section aria-labelledby="team-heading" className="grid gap-4">
              <h2 id="team-heading" className="font-display text-3xl font-bold">
                Your team
              </h2>
              <TeamForm
                submitLabel="Join as team"
                pending={pending}
                onSubmit={(team) => void join({ as: 'team', team })}
              />
            </section>
          )}
          <section
            aria-labelledby="display-heading"
            className="grid gap-3 border-t border-line pt-6"
          >
            <h2 id="display-heading" className="font-display text-2xl font-bold">
              Setting up a TV?
            </h2>
            <p className="text-subtle">
              A display shows the room code, teams and questions for everyone. It never shows
              answers or host controls, and doesn’t take a team place.
            </p>
            <Button
              variant="outline"
              className="w-fit"
              disabled={pending}
              onClick={() => void join({ as: 'display' })}
            >
              <Tv size={18} aria-hidden />
              Join as display
            </Button>
          </section>
        </div>
      )}
    </main>
  )
}
