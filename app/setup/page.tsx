'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { z } from 'zod'
import { AppearanceAction } from '@/components/home-actions'
import { QuizEditor } from '@/components/quiz-editor'
import { RoundReview } from '@/components/round-review'
import { Button } from '@/components/ui/button'
import type { Command, View } from '@/src/questions/plan'
import { roomRequest } from '@/src/rooms/client'
import { preset, setupSchema, type Setup } from '@/src/questions/setup'

const counts = z.record(z.string(), z.int().nonnegative())
const inventory = z.object({ draft: counts, verified: counts })
const viewSchema = z.object({
  setup: setupSchema,
  reused: z.int(),
  rounds: z.array(
    z.object({
      types: counts,
      difficulty: counts,
      questions: z
        .array(
          z.object({ prompt: z.string(), answer: z.union([z.boolean(), z.number(), z.string()]) }),
        )
        .exactOptional(),
    }),
  ),
})
type Stock = z.infer<typeof inventory>
const errorText = 'Cannot reach quiz setup. Reload to try again.'
async function request(command: Command) {
  try {
    const response = await fetch('/api/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    const data: unknown = await response.json()
    if (!response.ok) return { error: z.object({ error: z.string() }).parse(data).error }
    return z.object({ availability: inventory.optional(), view: viewSchema.nullable() }).parse(data)
  } catch {
    return { error: errorText }
  }
}

function Presets({
  stock,
  change,
  quick,
}: {
  stock: Stock
  change: (setup: Setup) => void
  quick: () => void
}) {
  const total = (pool: Record<string, number>) => Object.values(pool).reduce((sum, n) => sum + n, 0)
  return (
    <aside className="grid min-w-0 content-start gap-4">
      <p className="label text-secondary">{total(stock.verified)} verified questions</p>
      <Button onClick={quick}>
        Quick Start <ArrowRight size={18} aria-hidden />
      </Button>
      <p className="text-subtle">
        Classic defaults: five rounds of ten, mixed difficulty and one joker per team.
      </p>
      <div className="mt-3 border-t border-line pt-6">
        <p className="label mb-3 text-secondary">Development · {total(stock.draft)} drafts</p>
        <p className="mb-4">
          Try General Knowledge and Geography without using unreviewed questions in a live quiz.
        </p>
        <Button variant="outline" onClick={() => change(preset('rehearsal'))}>
          Rehearse with drafts
        </Button>
      </div>
    </aside>
  )
}

function Configure({
  setup,
  change,
  stock,
  submit,
}: {
  setup: Setup
  change: (setup: Setup) => void
  stock: Stock
  submit: () => void
}) {
  const draft = setup.pool === 'draft'
  return (
    <section className="grid min-w-0 gap-4">
      <h2 className="font-display text-3xl font-bold">
        {draft ? 'Draft rehearsal' : 'Custom Quiz'}
      </h2>
      {draft ? (
        <p className="text-subtle">
          Only drafts will be used. To leave rehearsal, choose a verified preset.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {(['short', 'classic', 'full'] as const).map((name) => (
          <Button key={name} variant="outline" onClick={() => change(preset(name))}>
            {{ short: 'Short & Sweet', classic: 'Classic', full: 'Full House' }[name]}
          </Button>
        ))}
      </div>
      <QuizEditor setup={setup} onChange={change} availability={stock[setup.pool]} />
      <p>
        {setup.rounds.length} rounds · {setup.rounds.reduce((n, r) => n + r.count, 0)} questions ·{' '}
        {setup.role === 'playing' ? 'Playing host' : 'Quizmaster'}
      </p>
      {setup.role === 'quizmaster' && (
        <p className="text-subtle">
          Preparing this quiz reveals its answers. To play later, you’ll need a fresh set of
          questions.
        </p>
      )}
      <Button onClick={submit}>{draft ? 'Prepare rehearsal' : 'Prepare quiz'}</Button>
    </section>
  )
}

function usePreparation() {
  const [stock, setStock] = useState<Stock>()
  const [setup, setSetup] = useState<Setup>(() => preset('classic'))
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(true)
  useEffect(() => {
    let active = true
    void request({ action: 'inventory' }).then((result) => {
      if (!active) return
      setPending(false)
      if ('error' in result || !result.availability) {
        setError('error' in result ? result.error : errorText)
        return
      }
      setStock(result.availability)
      setView(result.view)
      if (result.view) setSetup(result.view.setup)
    })
    return () => {
      active = false
    }
  }, [])
  function change(next: Setup) {
    setSetup(next)
    setView(null)
    setError('')
  }
  async function send(command: Command) {
    setPending(true)
    setError('')
    const result = await request(command)
    setPending(false)
    if ('error' in result) setError(result.error)
    else if (result.view) {
      setView(result.view)
      setSetup(result.view.setup)
    }
    document.getElementById('setup-feedback')?.focus()
  }
  async function open(next: () => void) {
    setPending(true)
    setError('')
    const result = await roomRequest({ action: 'create', team: null })
    if (result.error) {
      setPending(false)
      setError(result.error)
      document.getElementById('setup-feedback')?.focus()
    } else next()
  }
  return { stock, setup, view, error, pending, change, send, open }
}

export default function SetupPage() {
  const router = useRouter()
  const { stock, setup, view, error, pending, change, send, open } = usePreparation()
  const prepare = (next: Setup) => send({ action: 'prepare', setup: next, history: [] })
  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-[5%] py-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <Link className="flex min-h-12 items-center gap-2 font-display text-2xl font-bold" href="/">
          <ArrowLeft aria-hidden />
          Pub Quiz
        </Link>
        <AppearanceAction />
      </header>
      <h1 className="font-display text-5xl font-extrabold tracking-tight sm:text-7xl">
        Quiz setup
      </h1>
      <div id="setup-feedback" tabIndex={-1} className="my-6 scroll-mt-8">
        {pending && <p role="status">Checking availability…</p>}
        {error && (
          <p className="rounded-lg border border-line p-4 text-accent" role="alert">
            {error}
          </p>
        )}
      </div>
      {stock && (
        <fieldset
          disabled={pending}
          className="grid min-w-0 items-start gap-9 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
        >
          <Presets stock={stock} change={change} quick={() => void prepare(preset('classic'))} />
          {view ? (
            <RoundReview
              view={view}
              edit={() => change(view.setup)}
              send={send}
              open={() => void open(() => router.push('/room'))}
            />
          ) : (
            <Configure
              stock={stock}
              setup={setup}
              change={change}
              submit={() => void prepare(setup)}
            />
          )}
        </fieldset>
      )}
    </main>
  )
}
