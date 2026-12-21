import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="label text-accent">In development</p>
      <h1 className="font-display text-7xl font-extrabold tracking-tight sm:text-9xl">Pub Quiz</h1>
      <p className="max-w-sm text-lg text-balance">
        A traditional quiz night for friends and family. One phone per team.
      </p>
      <Link className="action" href="/design">
        Preview the design <ArrowRight aria-hidden />
      </Link>
    </main>
  )
}
