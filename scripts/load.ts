/* eslint-disable no-console, @typescript-eslint/no-explicit-any -- a CLI that prints a report
   and reads loosely typed JSON responses from the app's own API. */
// Synthetic room load against a local production build on the development branch only.
// Usage: APP_ORIGIN=http://127.0.0.1:3179 HOST_PASSCODE=... tsx scripts/load.ts
import { preset } from '../src/questions/setup'

const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:3179'
const passcode = process.env.HOST_PASSCODE
const teams = Number(process.env.LOAD_TEAMS ?? 19)
const questions = 10
const editsPerAnswer = 3
const pollMs = 3_000
if (!passcode) throw new Error('Set HOST_PASSCODE for the running test server')
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))
  throw new Error('Local servers only')

type Sample = { action: string; ms: number; status: number }
const samples: Sample[] = []
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

class Client {
  cookie = ''
  async call(path: string, body: object, action = (body as { action?: string }).action ?? path) {
    const started = performance.now()
    const response = await fetch(origin + path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: JSON.stringify(body),
    })
    const set = response.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    samples.push({ action, ms: performance.now() - started, status: response.status })
    return { status: response.status, data: (await response.json()) as Record<string, any> }
  }
  room(body: object) {
    return this.call('/api/rooms', body)
  }
}

function report(started: number, revisions: number) {
  const byAction = new Map<string, Sample[]>()
  for (const s of samples) byAction.set(s.action, [...(byAction.get(s.action) ?? []), s])
  const pct = (values: number[], p: number) =>
    values.sort((a, b) => a - b)[
      Math.min(values.length - 1, Math.floor((p / 100) * values.length))
    ] ?? 0
  const rows = [...byAction].map(([action, list]) => ({
    action,
    requests: list.length,
    p50: Math.round(
      pct(
        list.map((s) => s.ms),
        50,
      ),
    ),
    p95: Math.round(
      pct(
        list.map((s) => s.ms),
        95,
      ),
    ),
    max: Math.round(Math.max(...list.map((s) => s.ms))),
    failures: list.filter((s) => s.status >= 500 || s.status === 429).length,
    refusals: list.filter((s) => s.status >= 400 && s.status < 500 && s.status !== 429).length,
  }))
  console.table(rows)
  const seconds = (performance.now() - started) / 1000
  console.log(
    JSON.stringify({
      teams,
      seconds: Math.round(seconds),
      requests: samples.length,
      requestsPerMinute: Math.round((samples.length / seconds) * 60),
      changeNotifications: revisions,
      ablyMessagesEstimate: revisions * (teams + 2),
    }),
  )
}

async function main() {
  const host = new Client()
  await host.call('/api/access', { action: 'host', passcode }, 'unlock')
  await host.call(
    '/api/setup',
    { action: 'prepare', setup: preset('rehearsal'), history: [] },
    'prepare',
  )
  const opened = await host.room({ action: 'create', team: null })
  if (opened.status !== 200)
    throw new Error(`Could not open a room: ${JSON.stringify(opened.data)}`)
  const lobby = (await host.room({ action: 'view' })).data.view
  const players = Array.from({ length: teams }, () => new Client())
  await Promise.all(
    players.map((p, i) =>
      p.room({
        action: 'join',
        via: { code: lobby.code },
        member: { as: 'team', team: { name: `Load ${i}`, emoji: '🦉', colour: 'mint' } },
      }),
    ),
  )
  const started = performance.now()
  const firstRevision = (await host.room({ action: 'view' })).data.view.revision as number
  await host.room({ action: 'start' })
  let running = true
  const polling = players.map(async (p) => {
    while (running) {
      await p.room({ action: 'view', live: false })
      await sleep(pollMs + Math.random() * 2_000)
    }
  })
  let seq = 1
  for (let q = 0; q < questions; q++) {
    await host.room({ action: 'play', command: 'present' })
    const items = (await players[0]!.room({ action: 'view' })).data.view.game.questions as {
      type: string
      options?: string[]
    }[]
    const item = items[q]!
    const value = (n: number) =>
      item.type === 'numerical'
        ? n
        : item.type === 'true_false'
          ? n % 2 === 0
          : item.type === 'multiple_choice'
            ? item.options![n % 4]
            : `Answer ${n}`
    await Promise.all(
      players.map(async (p, i) => {
        for (let e = 0; e < editsPerAnswer; e++) {
          await p.room({ action: 'answer', round: 0, position: q, value: value(i + e), seq: seq++ })
          await sleep(200 + Math.random() * 300)
        }
      }),
    )
  }
  await host.room({ action: 'play', command: 'close' })
  await sleep(3_500)
  await host.room({ action: 'view' })
  await host.room({ action: 'play', command: 'revealAll' })
  const review = (await host.room({ action: 'view' })).data.view.game.host.review
  for (const g of review.groups)
    await host.room({ action: 'rule', position: g.position, group: g.group, correct: true })
  await host.room({ action: 'play', command: 'results' })
  running = false
  await Promise.all(polling)
  const lastRevision = (await host.room({ action: 'view' })).data.view.revision as number
  report(started, lastRevision - firstRevision)
  await host.room({ action: 'close' })
  await Promise.all(
    [host, ...players].map((c) => c.call('/api/access', { action: 'forget' }, 'forget')),
  )
}

void main()
