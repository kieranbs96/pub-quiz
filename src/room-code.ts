// A room code is a label, not a number. Never drop a leading zero or truncate a paste.
export function parseRoomCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\s/g, '')
  return /^[0-9]{6}$/.test(digits) ? digits : null
}
