import Link from 'next/link'
import { ArrowUpRight, Sparkle } from 'lucide-react'
import { AppearanceAction, EntryActions } from '@/components/home-actions'
import './home.css'

export default function Home() {
  return (
    <main className="home">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="label flex items-center gap-2 text-secondary">
          <Sparkle size={18} fill="currentColor" aria-hidden />
          Preview
        </p>
        <AppearanceAction />
      </header>
      <div className="stage">
        <div className="min-w-0">
          <h1 className="font-display font-extrabold">
            Pub <span>Quiz</span>
          </h1>
          <p className="mt-6 text-lg text-balance text-subtle">
            Gather your friends. One phone per team.
          </p>
        </div>
        <EntryActions />
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line pt-3 text-sm text-subtle">
        <p>Rooms are a development preview.</p>
        <Link
          href="/design"
          className="inline-flex min-h-12 items-center gap-1 font-semibold text-secondary underline underline-offset-4"
        >
          Try a sample question <ArrowUpRight aria-hidden size={18} />
        </Link>
      </footer>
    </main>
  )
}
