'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, Check, Monitor, RotateCcw, Smartphone, X } from 'lucide-react'
import { useAppearance } from '@/components/appearance'
import { Button } from '@/components/ui/button'
import { defaults } from '@/src/appearance'

const options = ['Toronto', 'Ottawa', 'Montréal', 'Vancouver']
const prompt = 'What is the capital of Canada?'
const preferences = [
  ['light', 'Light mode'],
  ['contrast', 'High contrast'],
  ['large', 'Larger questions and answers'],
  ['reduced', 'Reduce motion'],
] as const

function Settings() {
  const { settings, save, temporary } = useAppearance()
  return (
    <fieldset className="min-w-0">
      <legend className="font-display text-3xl font-bold">Appearance</legend>
      <p className="mt-2 mb-4 text-subtle" aria-live="polite">
        {temporary
          ? 'Storage unavailable. Changes last until you reload.'
          : 'Settings apply to this browser only.'}
      </p>
      {preferences.map(([key, label]) => (
        <label
          key={key}
          className="flex min-h-14 cursor-pointer items-center justify-between gap-4 border-t border-line py-3"
        >
          {label}
          <input
            type="checkbox"
            checked={settings[key]}
            onChange={(event) => save({ ...settings, [key]: event.target.checked })}
          />
        </label>
      ))}
      <Button className="mt-4" variant="outline" onClick={() => save(defaults)}>
        <RotateCcw size={18} aria-hidden />
        Reset settings
      </Button>
    </fieldset>
  )
}

function PlayerSample({ active }: { active: boolean }) {
  const [choice, select] = useState('')
  const [revealed, show] = useState(false)
  if (!active) return null
  const correct = choice === 'Ottawa'
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        show(true)
      }}
    >
      <fieldset className="min-w-0">
        <legend className="question mb-7">{prompt}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {options.map((city) => (
            <label key={city} className="choice">
              <input
                type="radio"
                name="city"
                value={city}
                checked={choice === city}
                onChange={() => {
                  select(city)
                  show(false)
                }}
              />
              {city}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!choice}>
          Check answer
        </Button>
        <p
          role="status"
          className="flex items-center gap-2 font-semibold"
          style={{ color: correct ? 'var(--success)' : 'var(--accent)' }}
        >
          {revealed &&
            (correct ? (
              <>
                <Check aria-hidden />
                Correct: Ottawa
              </>
            ) : (
              <>
                <X aria-hidden />
                Incorrect. The answer is Ottawa.
              </>
            ))}
        </p>
      </div>
    </form>
  )
}

function DisplaySample() {
  return (
    <section
      data-display=""
      aria-label="Shared display example"
      className="rounded-3xl border-2 border-line px-[5%] py-12 text-center"
    >
      <p className="label text-secondary">Round 01 · Geography · 01 / 10</p>
      <h2 className="question my-10">{prompt}</h2>
      <ul className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2">
        {options.map((city) => (
          <li key={city} className="choice justify-center">
            {city}
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function DesignPreview() {
  const [display, setDisplay] = useState(false)
  return (
    <main className="mx-auto max-w-[110rem] px-[5%] py-6 sm:py-12">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-5 border-b border-line pb-6">
        <Link className="flex min-h-12 items-center gap-2 font-display text-2xl font-bold" href="/">
          <ArrowLeft size={20} aria-hidden />
          Pub Quiz
        </Link>
        <Button variant="outline" onClick={() => setDisplay(!display)}>
          {display ? (
            <>
              <Smartphone aria-hidden />
              Player preview
            </>
          ) : (
            <>
              <Monitor aria-hidden />
              TV preview
            </>
          )}
        </Button>
      </header>
      <h1 className="mb-8 font-display text-5xl font-extrabold tracking-tight sm:text-7xl">
        Design preview<span className="text-accent">.</span>
      </h1>
      {display && <DisplaySample />}
      <div className="grid gap-14 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section hidden={display} className="min-w-0">
          <h2 className="label mb-4 text-secondary">Geography · Sample question</h2>
          <PlayerSample active={!display} />
        </section>
        <div className={display ? 'mt-8' : ''}>
          <Settings />
        </div>
      </div>
    </main>
  )
}
