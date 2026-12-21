import type { NextResponse } from 'next/server'
import { sessionCookie, sessionSeconds } from './session'

// An empty token clears the cookie.
export function setSession(response: NextResponse, token: string) {
  response.cookies.set(sessionCookie, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: token ? sessionSeconds : 0,
  })
}
