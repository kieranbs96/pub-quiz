import { readdirSync, readFileSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { assertDevelopment } from '../src/access/development'
import {
  categories,
  parseBank,
  summarise,
  type Batch,
  type Question,
} from '../src/questions/editorial'
import { seedBank } from '../src/questions/seed'

const seeding = process.argv.includes('--seed')

function load(directory: string, stage: Batch['stage']): Batch[] {
  try {
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => {
        const file = `${directory}/${entry.name}`
        return { file, stage, json: readFileSync(file, 'utf8') }
      })
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'ENOENT' &&
      'syscall' in error &&
      error.syscall === 'scandir'
    ) {
      if (seeding) throw new Error(`Cannot seed without ${directory}`)
      return []
    }
    throw error
  }
}

async function seed(records: Question[]) {
  let url: string
  try {
    url = assertDevelopment(process.env)
  } catch {
    process.stderr.write('Question seeding requires the approved development endpoint.\n')
    process.exitCode = 1
    return
  }
  await seedBank(drizzle(neon(url)), records)
  process.stdout.write(`Seeded ${records.length} active questions on development.\n`)
}

const batches = [...load('content/drafts', 'draft'), ...load('content/questions', 'verified')]
const { records, errors } = parseBank(batches)
if (!batches.length) throw new Error('No question JSON batches found')
if (errors.length) {
  process.stderr.write(`${errors.join('\n')}\n`)
  process.exitCode = 1
} else {
  const totals = summarise(records)
  process.stdout.write(
    `${batches.length} files: ${records.length} unique records, ${totals.draft} drafts, ${totals.verified} verified. Structural checks only.\n`,
  )
  if (process.argv.includes('--stats')) {
    for (const category of categories) {
      const rows = records.filter((row) => row.category === category)
      if (rows.length) process.stdout.write(`${category}: ${JSON.stringify(summarise(rows))}\n`)
    }
    process.stdout.write(
      `Classic (50): at least ${Math.max(0, 50 - totals.verified)} more verified questions needed.\n`,
    )
  }
  if (seeding) {
    seed(records).catch(() => {
      // Drizzle errors can include bound question payloads. Never print them or connection strings.
      process.stderr.write('Seed failed. Check the database connection and migrations.\n')
      process.exitCode = 1
    })
  }
}
