import { readdirSync, readFileSync } from 'node:fs'
import { categories, parseBank, summarise, type Batch } from '../src/questions/editorial'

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
    )
      return []
    throw error
  }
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
}
