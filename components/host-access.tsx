'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Button } from './ui/button'

type Command =
  | { action: 'status' | 'forget' }
  | { action: 'guest'; code: string }
  | { action: 'host'; passcode: string }
const unavailable = 'Access is unavailable. Please try again.'

export async function requestAccess(command: Command) {
  try {
    const response = await fetch('/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    })
    if (response.status === 429)
      return { error: 'Too many attempts. Wait one minute and try again.' }
    if (response.status === 401) return { error: 'That passcode is incorrect. Please try again.' }
    if (!response.ok) return { error: unavailable }
    const data: unknown = await response.json()
    if (data && typeof data === 'object' && 'canHost' in data && typeof data.canHost === 'boolean')
      return { canHost: data.canHost }
    return { error: unavailable }
  } catch {
    return { error: unavailable }
  }
}

export function HostAccess() {
  const [pending, setPending] = useState(true)
  const [allowed, setAllowed] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    void requestAccess({ action: 'status' }).then((result) => {
      if (!active) return
      setAllowed(result.canHost ?? false)
      setMessage(result.error ?? '')
      setPending(false)
    })
    return () => {
      active = false
    }
  }, [])

  async function change(command: Command) {
    setPending(true)
    setMessage('')
    const result = await requestAccess(command)
    if (result.canHost !== undefined) setAllowed(result.canHost)
    setMessage(result.error ?? '')
    setPending(false)
  }

  return (
    <>
      <h2 className="font-display text-3xl font-bold">Host a Quiz</h2>
      {allowed ? (
        <>
          <p className="mt-4 font-bold" role="status">
            Hosting unlocked
          </p>
          <p className="my-4 text-subtle">Prepare a quiz, then open a lobby for teams to join.</p>
          <div className="mb-4">
            <Link className="action" href="/setup">
              Set up a quiz
            </Link>
          </div>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => void change({ action: 'forget' })}
          >
            Forget this device
          </Button>
        </>
      ) : (
        <form
          className="mt-5 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (pending) return
            const input = event.currentTarget.querySelector('input')
            if (!input) return
            void change({ action: 'host', passcode: input.value })
            event.currentTarget.reset()
          }}
        >
          <label htmlFor="host-passcode">Host passcode</label>
          <input
            className="rounded-lg border-2 border-line p-3 min-w-0"
            required
            type="password"
            id="host-passcode"
            maxLength={128}
            autoComplete="current-password"
            disabled={pending}
          />
          <Button type="submit" disabled={pending}>
            {pending ? 'Checking access…' : 'Unlock hosting'}
          </Button>
        </form>
      )}
      {message && (
        <p className="mt-3 text-accent" role="alert">
          {message}
        </p>
      )}
      <Link href="/design" className="mt-5 inline-block py-2 text-secondary underline">
        Try a sample question
      </Link>
    </>
  )
}
