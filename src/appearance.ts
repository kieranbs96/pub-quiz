export const defaults = {
  light: false,
  contrast: false,
  large: false,
  reduced: false,
} as const

export type Appearance = { readonly [Key in keyof typeof defaults]: boolean }

export function readAppearance(raw: string | null): Appearance {
  if (!raw) return defaults
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return defaults
    const { light, contrast, large, reduced } = parsed as Partial<Appearance>
    if (
      typeof light !== 'boolean' ||
      typeof contrast !== 'boolean' ||
      typeof large !== 'boolean' ||
      typeof reduced !== 'boolean'
    )
      return defaults
    return { light, contrast, large, reduced }
  } catch {
    // Invalid or obsolete device settings must never prevent entry.
    return defaults
  }
}
