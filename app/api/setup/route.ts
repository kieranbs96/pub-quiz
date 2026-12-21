import type { NextRequest } from 'next/server'
import { sessionCookie, sessionDigest, validGrant } from '@/src/access/session'
import { consume } from '@/src/access/store'
import { readCommand } from '@/src/read-command'
import { database } from '@/src/database'
import { planCommand, planQuiz, projectPlan } from '@/src/questions/plan'
import { readHost, inventory, savePlan } from '@/src/questions/plans-store'
import { loadPool } from '@/src/questions/seed'

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
const denied = () => reply({ error: 'Unlock hosting on the homepage to continue.' }, 403)

export async function POST(request: NextRequest) {
  const command = await readCommand(request, planCommand, 128 * 1024)
  if (typeof command === 'number') return reply({ error: 'Invalid setup request.' }, command)
  const token = request.cookies.get(sessionCookie)?.value
  const digest = sessionDigest(token)
  if (!digest || !token) return denied()
  try {
    if (!(await consume('setup')))
      return reply({ error: 'Please wait a minute before trying again.' }, 429)
    const host = await readHost(digest)
    if (!host || !validGrant(token, host.grant)) return denied()
    if (command.action === 'inventory')
      return reply({
        availability: await inventory(),
        view: host.plan ? projectPlan(host.plan) : null,
      })
    const pool = command.action === 'prepare' ? command.setup.pool : host.plan?.setup.pool
    if (!pool) return reply({ error: 'Prepare a quiz first.' }, 409)
    const result = planQuiz(command, await loadPool(database(), pool), host.plan ?? undefined)
    if ('error' in result) return reply(result, 422)
    if (!(await savePlan(host.id, host.version, result)))
      return reply({ error: 'Your setup changed in another tab. Reload to see it.' }, 409)
    return reply({ view: projectPlan(result) })
  } catch {
    // eslint-disable-next-line no-console -- omit private question data, cookies and connection errors
    console.error('Could not load or save the quiz preparation')
    return reply({ error: 'Quiz setup is unavailable. Please try again.' }, 503)
  }
}
