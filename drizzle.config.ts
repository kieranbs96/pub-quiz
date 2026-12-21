import { defineConfig } from 'drizzle-kit'
import { assertDevelopment } from './src/access/development'

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/access/schema.ts',
  out: './drizzle',
  dbCredentials: { url: assertDevelopment(process.env, true) },
})
