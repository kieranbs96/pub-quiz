import type { z } from 'zod'
import type { roomCommand } from './commands'
import type { LobbyView } from './view'

export type RoomCommandInput = z.input<typeof roomCommand>
export type RoomResult = {
  ok?: boolean
  // HTTP status; 0 when the request never completed. Lets callers retry only transient failures.
  status?: number
  seq?: number
  error?: string
  view?: LobbyView | null
  channel?: string
  room?: { entry: 'open' | 'locked'; full: boolean }
}
const unavailable = 'Can’t reach the room. Check your connection and try again.'

// The server validates every field; this only shapes errors for display.
export async function roomRequest(command: RoomCommandInput): Promise<RoomResult> {
  try {
    const response = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    const data = (await response.json()) as RoomResult
    if (!response.ok)
      return {
        status: response.status,
        error: typeof data.error === 'string' ? data.error : unavailable,
      }
    return { ...data, status: response.status }
  } catch {
    return { status: 0, error: unavailable }
  }
}

// Session storage only: the join source never goes in a URL that reaches the server.
export const joinKey = 'pub-quiz:join'
