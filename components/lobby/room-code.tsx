'use client'

import { useMemo, useState } from 'react'
import { Copy, Share2 } from 'lucide-react'
import { encode } from 'uqr'
import { Button } from '../ui/button'

export function groupCode(code: string) {
  return `${code.slice(0, 3)} ${code.slice(3)}`
}

// The token travels in the fragment, which browsers never send to servers or in referrers.
export function inviteLink(invite: string) {
  return `${window.location.origin}/join#${invite}`
}

export function QrCode({ text, label }: { text: string; label: string }) {
  const { path, size } = useMemo(() => {
    const { data, size } = encode(text, { ecc: 'M', border: 2 })
    const path = data
      .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
      .join('')
    return { path, size }
  }, [text])
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="aspect-square w-full max-w-64 rounded-xl bg-white"
    >
      <path d={path} fill="#131318" />
    </svg>
  )
}

export function RoomCode({ code, invite }: { code: string; invite?: string | undefined }) {
  const [copied, setCopied] = useState('')
  const link = invite ? inviteLink(invite) : undefined
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(`${what} copied.`)
    } catch {
      setCopied(`Couldn’t copy. Select the ${what.toLowerCase()} instead.`)
    }
  }
  return (
    <section aria-labelledby="room-code-heading" className="grid min-w-0 gap-4">
      <h2 id="room-code-heading" className="label text-secondary">
        Room code
      </h2>
      <p className="font-mono text-[clamp(2.75rem,11vw,4.5rem)] leading-none font-semibold tracking-wider tabular-nums">
        <span aria-hidden>{groupCode(code)}</span>
        <span className="sr-only">{code.split('').join(' ')}</span>
      </p>
      {link && <QrCode text={link} label="QR code to join this room" />}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void copy(code, 'Code')}>
          <Copy size={18} aria-hidden />
          Copy code
        </Button>
        {link && (
          <Button variant="outline" onClick={() => void copy(link, 'Link')}>
            <Copy size={18} aria-hidden />
            Copy link
          </Button>
        )}
        {link && canShare && (
          <Button
            variant="outline"
            onClick={() =>
              void navigator.share({ title: 'Join my pub quiz', url: link }).catch(() => undefined)
            }
          >
            <Share2 size={18} aria-hidden />
            Share
          </Button>
        )}
      </div>
      <p role="status" className="text-subtle empty:hidden">
        {copied}
      </p>
    </section>
  )
}
