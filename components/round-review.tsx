import { RefreshCw } from 'lucide-react'
import type { Command, View } from '@/src/questions/plan'
import { Button } from './ui/button'

function distribution(counts: Record<string, number>) {
  return Object.entries(counts)
    .map(([key, count]) => `${count} ${key.replaceAll('_', ' ')}`)
    .join(' · ')
}

export function RoundReview({
  view,
  edit,
  send,
  open,
}: {
  view: View
  edit: () => void
  send: (command: Command) => void
  open: () => void
}) {
  const { setup, rounds, reused } = view
  return (
    <section className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-4xl font-bold">Round review</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={edit}>
            Edit settings
          </Button>
          <Button onClick={open}>Open lobby</Button>
        </div>
      </div>
      <p className="text-subtle">
        {setup.pool === 'draft'
          ? 'Development rehearsal: the lobby labels these unreviewed drafts.'
          : 'Saved for this host session until you open a lobby.'}{' '}
        {setup.role === 'playing'
          ? 'Questions and answers stay hidden while you play.'
          : 'Quizmaster preview is private. Previewed questions cannot be used if you switch to playing host.'}
      </p>
      {reused > 0 && (
        <p role="status">{reused} previously used questions included, oldest first.</p>
      )}
      {rounds.map((round, index) => (
        <article key={index} className="min-w-0 rounded-2xl border border-line bg-surface p-5">
          <p className="label text-secondary">
            Round {index + 1} · {setup.rounds[index]?.count} questions
          </p>
          <h3 className="my-2 font-display text-3xl font-bold">{setup.rounds[index]?.category}</h3>
          <p>{distribution(round.difficulty)}</p>
          <p className="mb-4 text-subtle">{distribution(round.types)}</p>
          <Button
            variant="outline"
            aria-label={`Regenerate round ${index + 1}`}
            onClick={() => send({ action: 'regenerate', round: index })}
          >
            <RefreshCw size={16} aria-hidden />
            Regenerate
          </Button>
          {round.questions && (
            <details className="mt-4">
              <summary className="min-h-12 cursor-pointer py-3 font-semibold">
                Show questions and answers
              </summary>
              <ol>
                {round.questions.map(({ prompt, answer }, i) => (
                  <li key={i} className="border-t border-line py-4">
                    <p>
                      {i + 1}. {prompt}
                    </p>
                    <p className="my-3 font-medium text-secondary">Answer: {String(answer)}</p>
                    <Button
                      variant="outline"
                      aria-label={`Replace question ${i + 1}`}
                      onClick={() => send({ action: 'replace', round: index, item: i })}
                    >
                      Replace
                    </Button>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </article>
      ))}
    </section>
  )
}
