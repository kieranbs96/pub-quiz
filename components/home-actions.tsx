'use client'

import { useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { HostAccess } from './host-access'
import { ArrowRight, Mic, SlidersHorizontal, X } from 'lucide-react'
import { parseRoomCode } from '@/src/room-code'
import { joinKey } from '@/src/rooms/client'
import { Settings } from './settings'
import { Button } from './ui/button'

function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true)
          ref.current?.showModal()
        }}
      >
        {icon}
        {title}
      </Button>
      <dialog ref={ref} onClose={() => setOpen(false)} aria-label={title} className="home-panel">
        <Button
          variant="outline"
          aria-label="Close"
          className="mb-4 ml-auto flex!"
          onClick={() => ref.current?.close()}
        >
          <X size={18} aria-hidden />
        </Button>
        {open && children}
      </dialog>
    </>
  )
}

export function AppearanceAction() {
  return (
    <Panel title="Appearance" icon={<SlidersHorizontal size={18} aria-hidden />}>
      <Settings />
    </Panel>
  )
}

function HostAction() {
  return (
    <Panel title="Host a Quiz" icon={<Mic size={20} aria-hidden />}>
      <HostAccess />
    </Panel>
  )
}

export function EntryActions() {
  const input = useRef<HTMLInputElement>(null)
  const [invalid, setInvalid] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const router = useRouter()

  // Keep the code out of the URL; the join page reads it from this tab only.
  function startJoin(code: string) {
    setPending(true)
    try {
      sessionStorage.setItem(joinKey, JSON.stringify({ code }))
      router.push('/join')
    } catch {
      setPending(false)
      setMessage('This browser blocked temporary storage. Allow site data and try again.')
    }
  }

  return (
    <div className="entry">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          const code = parseRoomCode(input.current?.value)
          if (pending) return
          setInvalid(!code)
          if (!code) input.current?.focus()
          else startJoin(code)
        }}
      >
        <label className="block font-display text-3xl font-bold" htmlFor="room-code">
          Room code
        </label>
        <p id="hint" className="mt-1 mb-5 text-subtle">
          Enter the six digits from your host.
        </p>
        <input
          id="room-code"
          ref={input}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          placeholder="000 000"
          required
          aria-invalid={invalid}
          aria-describedby={invalid ? 'hint problem' : 'hint'}
          readOnly={pending}
          onChange={() => {
            setInvalid(false)
            setMessage('')
          }}
        />
        {invalid && (
          <p id="problem" role="alert" className="mt-3 font-medium text-accent">
            Use exactly six digits, for example 012 345.
          </p>
        )}
        <Button type="submit" disabled={pending} className="mt-4">
          Join a Quiz <ArrowRight aria-hidden />
        </Button>
        <p role="status" className="text-subtle not-empty:mt-4">
          {pending ? 'Opening the room…' : message}
        </p>
      </form>
      <div aria-hidden className="divider label text-subtle">
        or
      </div>
      <HostAction />
    </div>
  )
}
