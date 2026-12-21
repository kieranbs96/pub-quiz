import { z } from 'zod'

export const categories = [
  'General Knowledge',
  'Geography',
  'History',
  'Sport',
  'Film',
  'Television',
  'Music',
  'Science & Nature',
  'Food & Drink',
  'Literature',
  'Technology & Gaming',
  'British Culture',
  'Entertainment & Celebrities',
  'Arts & Culture',
  'Brain Teasers',
] as const

const text = z.string().trim().min(1).max(1000)
const normalise = (value: string) =>
  value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
const distinct = (values: string[]) => new Set(values.map(normalise)).size === values.length
const common = {
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*-\d{3}-\d{3}$/),
  category: z.enum(categories),
  regionTags: z.tuple([z.enum(['uk', 'international'])]),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  prompt: text,
  explanation: text,
  source: z.strictObject({ publisher: text, title: text, url: z.url({ protocol: /^https$/ }) }),
  status: z.enum(['draft', 'verified']),
  lastVerifiedAt: z.iso.date().nullable(),
}

export const question = z
  .discriminatedUnion('type', [
    z.strictObject({
      ...common,
      type: z.literal('free_text'),
      answer: text,
      acceptedAnswers: z.array(text),
    }),
    z.strictObject({
      ...common,
      type: z.literal('multiple_choice'),
      answer: text,
      options: z.array(text).length(4),
    }),
    z.strictObject({ ...common, type: z.literal('true_false'), answer: z.boolean() }),
    z.strictObject({
      ...common,
      type: z.literal('numerical'),
      answer: z.number(),
      unit: text,
      tolerance: z.number().nonnegative(),
    }),
  ])
  .superRefine((row, ctx) => {
    const error = (field: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [field], message })
    if (
      row.status === 'draft'
        ? row.lastVerifiedAt !== null
        : !row.lastVerifiedAt || row.lastVerifiedAt > new Date().toISOString().slice(0, 10)
    ) {
      error(
        'lastVerifiedAt',
        'Use null for drafts or a non-future review date for verified questions',
      )
    }
    if (row.type === 'free_text' && !distinct([row.answer, ...row.acceptedAnswers]))
      error('acceptedAnswers', 'Duplicate answer or alias')
    if (
      row.type === 'multiple_choice' &&
      (!distinct(row.options) || !row.options.includes(row.answer))
    )
      error('options', 'Provide four distinct choices including the exact answer')
    if (row.type === 'true_false' && !/^true or false:/i.test(row.prompt))
      error('prompt', 'Begin with True or false:')
  })

export type Question = z.infer<typeof question>
export type Batch = { file: string; stage: Question['status']; json: string }

function parseBatch({ file, stage, json }: Batch) {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { records: [], errors: [`${file}: invalid JSON`] }
  }
  if (!Array.isArray(data) || !data.length)
    return { records: [], errors: [`${file}: expected a non-empty array`] }
  const records: Question[] = []
  const errors: string[] = []
  data.forEach((raw: unknown, index) => {
    const parsed = question.safeParse(raw)
    const location = `${file} row ${index + 1}`
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        errors.push(`${location} ${issue.path.join('.')}: ${issue.message}`)
    } else if (parsed.data.status !== stage) {
      errors.push(`${location} ${parsed.data.id}: expected ${stage} status`)
    } else records.push(parsed.data)
  })
  return { records, errors }
}

export function parseBank(batches: Batch[]) {
  const ids = new Map<string, string>()
  const prompts = new Map<string, string>()
  const records: Question[] = []
  const errors: string[] = []
  for (const batch of batches) {
    const parsed = parseBatch(batch)
    errors.push(...parsed.errors)
    for (const row of parsed.records) {
      const location = `${batch.file} ${row.id}`
      const key = normalise(row.prompt).replace(/[?.!]+$/, '')
      if (ids.has(row.id)) errors.push(`${location}: duplicate ID with ${ids.get(row.id)}`)
      if (prompts.has(key)) errors.push(`${location}: duplicate prompt with ${prompts.get(key)}`)
      ids.set(row.id, location)
      prompts.set(key, location)
      records.push(row)
    }
  }
  return { records, errors }
}

export function summarise(rows: Question[]) {
  const counts = (keys: string[]) =>
    Object.fromEntries(
      [...new Set(keys)].map((k) => [k, keys.filter((value) => value === k).length]),
    )
  const verified = rows.filter((q) => q.status === 'verified').length
  return {
    draft: rows.length - verified,
    verified,
    types: counts(rows.map((q) => q.type)),
    difficulty: counts(rows.map((q) => q.difficulty)),
    regions: counts(rows.map((q) => q.regionTags[0])),
  }
}
