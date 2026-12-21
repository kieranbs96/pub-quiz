'use client'

import { RotateCcw } from 'lucide-react'
import { useAppearance } from '@/components/appearance'
import { Button } from '@/components/ui/button'
import { defaults } from '@/src/appearance'

const preferences = [
  ['light', 'Light mode'],
  ['contrast', 'High contrast'],
  ['large', 'Larger questions and answers'],
  ['reduced', 'Reduce motion'],
] as const

export function Settings() {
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
