import { defineConfig } from 'drizzle-kit'
import { assertDevelopment } from './src/access/development'

export default defineConfig({
  dialect: 'postgresql',
  schema: [
    './src/access/schema.ts',
    './src/questions/schema.ts',
    './src/questions/plan-schema.ts',
    './src/rooms/schema.ts',
    './src/play/schema.ts',
  ],
  out: './drizzle',
  dbCredentials: { url: assertDevelopment(process.env, true) },
})
