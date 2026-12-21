'use client'

import { useState } from 'react'
import { AlertTriangle, Check, CloudOff, Loader2 } from 'lucide-react'
import { parseNumber, type Entry } from '@/src/play/drafts'
import type { AnswerValue, GameView } from '@/src/play/view'
import { answerLength } from '@/src/play/answers'

type Item = GameView['questions'][number]

const statusText: Record<Entry['status'], string> = {
  saved: 'Saved',
  pending: 'Saving…',
  saving: 'Saving…',
  offline: 'Offline. Will retry.',
  held: 'Waiting to save while the quiz is paused.',
  rejected: 'Not saved',
}

function SaveStatus({ entry, id }: { entry: Entry | undefined; id: string }) {
  if (!entry)
    return (
      <p id={id} className="sr-only">
        Not answered yet.
      </p>
    )
  const Icon = {
    saved: Check,
    pending: Loader2,
    saving: Loader2,
    offline: CloudOff,
    held: CloudOff,
    rejected: AlertTriangle,
  }[entry.status]
  const tone =
    entry.status === 'saved'
      ? 'text-(--success)'
      : entry.status === 'rejected'
        ? 'text-accent'
        : 'text-subtle'
  return (
    <p id={id} className={`flex items-center gap-1 text-sm ${tone}`}>
      <Icon size={16} aria-hidden />
      {entry.status === 'rejected' && entry.error ? entry.error : statusText[entry.status]}
    </p>
  )
}

function TextAnswer({
  item,
  entry,
  disabled,
  describedBy,
  edit,
}: {
  item: Item
  entry: Entry | undefined
  disabled: boolean
  describedBy: string
  edit: (value: AnswerValue, immediate: boolean) => void
}) {
  const numeric = item.type === 'numerical'
  const initial = entry?.value === null || entry?.value === undefined ? '' : String(entry.value)
  const [text, setText] = useState(initial)
  // Adopt a newer saved answer (another tab, or a stale write refused by the server).
  const [shownSeq, setShownSeq] = useState(entry?.seq ?? 0)
  if (entry?.status === 'saved' && entry.seq > shownSeq) {
    setShownSeq(entry.seq)
    setText(initial)
  }
  const [problem, setProblem] = useState('')
  const inputId = `answer-${item.position}`
  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="sr-only">
        Answer to question {item.position + 1}
      </label>
      <div className="flex min-w-0 items-center gap-2">
        <input
          id={inputId}
          className="min-w-0 flex-1 rounded-lg border-2 border-line bg-background p-3 text-lg"
          value={text}
          disabled={disabled}
          maxLength={numeric ? 24 : answerLength}
          inputMode={numeric ? 'decimal' : 'text'}
          autoComplete="off"
          spellCheck={!numeric}
          aria-invalid={!!problem}
          aria-describedby={`${describedBy}${problem ? ` ${inputId}-problem` : ''}`}
          onChange={(event) => {
            const next = event.target.value
            setText(next)
            if (!numeric) return edit(next.trim() ? next : null, false)
            const parsed = parseNumber(next)
            setProblem(Number.isNaN(parsed) ? 'Enter a number, for example 1,345 or 3.5.' : '')
            if (!Number.isNaN(parsed)) edit(parsed, false)
          }}
        />
        {numeric && 'unit' in item && <span className="text-subtle">{item.unit}</span>}
      </div>
      {problem && (
        <p id={`${inputId}-problem`} role="alert" className="text-accent">
          {problem}
        </p>
      )}
    </div>
  )
}

function Choices({
  item,
  entry,
  disabled,
  describedBy,
  edit,
}: {
  item: Item
  entry: Entry | undefined
  disabled: boolean
  describedBy: string
  edit: (value: AnswerValue, immediate: boolean) => void
}) {
  const options: { label: string; value: string | boolean }[] =
    item.type === 'true_false'
      ? [
          { label: 'True', value: true },
          { label: 'False', value: false },
        ]
      : 'options' in item
        ? item.options.map((option) => ({ label: option, value: option }))
        : []
  return (
    <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2" aria-describedby={describedBy}>
      <legend className="sr-only">Choose an answer for question {item.position + 1}</legend>
      {options.map((option) => (
        <label key={option.label} className="choice">
          <input
            type="radio"
            name={`answer-${item.position}`}
            checked={entry?.value === option.value}
            disabled={disabled}
            onChange={() => edit(option.value, true)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}

export function QuestionCard({
  item,
  entry,
  disabled,
  latest,
  edit,
}: {
  item: Item
  entry: Entry | undefined
  disabled: boolean
  latest: boolean
  edit: (position: number, value: AnswerValue, immediate: boolean) => void
}) {
  const statusId = `status-${item.position}`
  const change = (value: AnswerValue, immediate: boolean) => edit(item.position, value, immediate)
  const tolerance = item.type === 'numerical' && 'tolerance' in item && item.tolerance > 0
  return (
    <article
      className={`grid min-w-0 gap-4 rounded-2xl border-2 bg-surface p-4 ${latest ? 'border-secondary' : 'border-line'}`}
      aria-labelledby={`prompt-${item.position}`}
    >
      <p className="label text-secondary">Question {item.position + 1}</p>
      <h3 id={`prompt-${item.position}`} className="question">
        {item.prompt}
      </h3>
      {tolerance && 'unit' in item && (
        <p className="text-subtle">
          Answers within {item.tolerance} {item.unit} of the correct answer score.
        </p>
      )}
      {item.type === 'free_text' || item.type === 'numerical' ? (
        <TextAnswer
          item={item}
          entry={entry}
          disabled={disabled}
          describedBy={statusId}
          edit={change}
        />
      ) : (
        <Choices
          item={item}
          entry={entry}
          disabled={disabled}
          describedBy={statusId}
          edit={change}
        />
      )}
      <SaveStatus entry={entry} id={statusId} />
    </article>
  )
}
