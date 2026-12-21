'use client'

import { useId, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Shuffle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  difficulties,
  setupSchema,
  shuffleCategories,
  topics,
  type Round,
  type Setup,
} from '@/src/questions/setup'

type EditorProps = {
  setup: Setup
  onChange: (next: Setup) => void
  availability: Record<string, number>
}

const lengths = Array.from({ length: 10 }, (_, index) => index + 1)
const counts = Array.from({ length: 11 }, (_, index) => index + 5)
const fields = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-4'
const standings = { round: 'After each round', final: 'Final only', always: 'Always visible' }
const roles = { playing: 'Playing host', quizmaster: 'Quizmaster' }

function Section({
  title,
  children,
  open,
}: {
  title: string
  children: ReactNode
  open?: boolean
}) {
  return (
    <details className="group rounded-2xl border border-line bg-surface px-4" open={open}>
      <summary className="flex min-h-16 cursor-pointer items-center justify-between gap-3 py-3 font-display text-xl font-bold hover:underline">
        {title}
        <ChevronDown className="text-secondary group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-4 pb-5 pt-1">{children}</div>
    </details>
  )
}

function Select<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format,
  description,
}: {
  label: string
  options: readonly T[]
  value: T | undefined
  onChange: (value: T) => void
  format?: (option: T) => string
  description?: string
}) {
  const id = useId()
  return (
    <div className="grid min-w-0 content-end gap-2">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-describedby={description}
        className="min-h-12 w-full min-w-0 cursor-pointer rounded-xl border-2 border-line bg-surface px-2 hover:border-secondary"
        value={value ?? ''}
        onChange={(event) => {
          const next = options.find((option) => String(option) === event.target.value)
          if (next !== undefined) onChange(next)
        }}
      >
        {value === undefined && (
          <option value="" disabled>
            Varies by round
          </option>
        )}
        {options.map((option) => (
          <option key={option} value={option}>
            {format ? format(option) : String(option).replace(/^./, (first) => first.toUpperCase())}
          </option>
        ))}
      </select>
    </div>
  )
}

function Length({ rounds, change }: { rounds: Round[]; change: (rounds: Round[]) => void }) {
  const first = rounds[0]
  const count = rounds.every((round) => round.count === first?.count) ? first?.count : undefined
  const difficulty = rounds.every((round) => round.difficulty === first?.difficulty)
    ? first?.difficulty
    : undefined

  function resize(length: number) {
    const unused = topics.filter((topic) => !rounds.some((round) => round.category === topic))
    const added = unused.slice(0, Math.max(0, length - rounds.length)).map((category) => ({
      category,
      count: count ?? 10,
      difficulty: difficulty ?? 'mixed',
      locked: false,
    }))
    change([...rounds.slice(0, length), ...added])
  }

  return (
    <Section title="Length and difficulty" open>
      <div className={fields}>
        <Select
          label="Number of rounds"
          options={lengths}
          value={rounds.length}
          onChange={resize}
        />
        <Select
          label="Questions per round"
          options={counts}
          value={count}
          onChange={(count) => change(rounds.map((round) => ({ ...round, count })))}
        />
        <Select
          label="Overall difficulty"
          options={difficulties}
          value={difficulty}
          onChange={(difficulty) => change(rounds.map((round) => ({ ...round, difficulty })))}
        />
      </div>
      <p className="text-sm text-subtle">
        Count and difficulty apply to every round. Customise individual rounds below.
      </p>
    </Section>
  )
}

function Availability({
  id,
  category,
  rounds,
  stock,
}: {
  id: string
  category: Round['category']
  rounds: Round[]
  stock: number
}) {
  const all = category === 'Pot Luck'
  const requested = rounds.reduce(
    (sum, item) => (all || item.category === category ? sum + item.count : sum),
    0,
  )
  const advice = all
    ? 'Choose fewer rounds or questions.'
    : 'Choose a different category or fewer questions.'
  return (
    <p
      id={id}
      className={requested > stock ? 'text-sm text-accent' : 'text-sm text-subtle'}
      aria-live="polite"
    >
      {all ? 'All categories' : category}: {stock} available, {requested} requested across the quiz.
      {requested > stock && ` ${advice}`}
    </p>
  )
}

function RoundOrder({
  index,
  last,
  locked,
  lock,
  move,
}: {
  index: number
  last: boolean
  locked: boolean
  lock: (locked: boolean) => void
  move: (index: number, to: number) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex min-h-12 cursor-pointer items-center gap-2">
        <input type="checkbox" checked={locked} onChange={(event) => lock(event.target.checked)} />
        Lock round {index + 1}
      </label>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          aria-label={`Move round ${index + 1} up`}
          disabled={index === 0}
          onClick={() => move(index, index - 1)}
        >
          <ArrowUp size={18} aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-label={`Move round ${index + 1} down`}
          disabled={last}
          onClick={() => move(index, index + 1)}
        >
          <ArrowDown size={18} aria-hidden />
        </Button>
      </div>
    </div>
  )
}

function Categories({
  rounds,
  change,
  availability,
}: {
  rounds: Round[]
  change: (rounds: Round[]) => void
  availability: EditorProps['availability']
}) {
  const id = useId()
  const [announcement, announce] = useState('')
  const total = topics.reduce(
    (sum, topic) => (topic === 'Pot Luck' ? sum : sum + (availability[topic] ?? 0)),
    0,
  )
  const available = (topic: Round['category']) =>
    availability[topic] ?? (topic === 'Pot Luck' ? total : 0)

  function move(index: number, to: number) {
    const current = rounds[index]
    const other = rounds[to]
    if (!current || !other) return
    change(
      rounds.map((round, position) =>
        position === to ? current : position === index ? other : round,
      ),
    )
    document.getElementById(`${id}-${to}`)?.focus()
    announce(`${current.category} moved to round ${to + 1}.`)
  }

  return (
    <Section title="Categories and order">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={rounds.every((round) => round.locked)}
          onClick={() => {
            change(shuffleCategories(rounds))
            announce('Unlocked categories shuffled.')
          }}
        >
          <Shuffle size={18} aria-hidden /> Shuffle categories
        </Button>
        <p className="text-sm text-subtle">Lock favourites to keep them when shuffling.</p>
      </div>
      <p className="text-sm text-subtle">
        Counts include all difficulties and question types. Pot Luck draws from all categories.
      </p>
      <div role="status" className="sr-only">
        {announcement}
      </div>
      {rounds.map((round, index) => {
        const number = index + 1
        const update = (patch: Partial<Round>) =>
          change(
            rounds.map((item, position) => (position === index ? { ...item, ...patch } : item)),
          )
        return (
          <fieldset
            key={index}
            id={`${id}-${index}`}
            tabIndex={-1}
            className="grid min-w-0 gap-3 border-t border-line pt-3"
          >
            <legend className="label pr-3 text-secondary">Round {number}</legend>
            <RoundOrder
              index={index}
              last={number === rounds.length}
              locked={round.locked}
              lock={(locked) => update({ locked })}
              move={move}
            />
            <div className="flex flex-wrap gap-4 [&>div]:grow [&>div]:basis-40 [&>div:first-child]:basis-64">
              <Select
                label={`Round ${number} category`}
                options={topics}
                value={round.category}
                format={(topic) => `${topic} (${available(topic)})`}
                description={`${id}-stock-${index}`}
                onChange={(category) => update({ category })}
              />
              <Select
                label={`Round ${number} questions`}
                options={counts}
                value={round.count}
                onChange={(count) => update({ count })}
              />
              <Select
                label={`Round ${number} difficulty`}
                options={difficulties}
                value={round.difficulty}
                onChange={(difficulty) => update({ difficulty })}
              />
            </div>
            <Availability
              id={`${id}-stock-${index}`}
              category={round.category}
              rounds={rounds}
              stock={available(round.category)}
            />
          </fieldset>
        )
      })}
    </Section>
  )
}

export function QuizEditor({ setup, onChange, availability }: EditorProps) {
  const change = (rounds: Round[]) => onChange({ ...setup, rounds })
  return (
    <div className="grid min-w-0 gap-3">
      <Length rounds={setup.rounds} change={change} />
      <Categories rounds={setup.rounds} change={change} availability={availability} />
      <Section title="Rules">
        <div className={fields}>
          <Select
            label="Question mix"
            options={setupSchema.shape.mix.options}
            value={setup.mix}
            onChange={(mix) => onChange({ ...setup, mix })}
          />
          <Select
            label="Standings"
            options={setupSchema.shape.leaderboard.options}
            value={setup.leaderboard}
            format={(value) => standings[value]}
            onChange={(leaderboard) => onChange({ ...setup, leaderboard })}
          />
          <Select
            label="Host mode"
            options={setupSchema.shape.role.options}
            value={setup.role}
            format={(value) => roles[value]}
            onChange={(role) => onChange({ ...setup, role })}
          />
        </div>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 font-medium">
          <input
            type="checkbox"
            checked={setup.joker}
            onChange={(event) => onChange({ ...setup, joker: event.target.checked })}
          />
          Double-points joker
        </label>
      </Section>
    </div>
  )
}
