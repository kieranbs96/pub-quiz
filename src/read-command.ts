import type { z } from 'zod'

export async function readCommand<T extends object>(
  request: Request,
  command: z.ZodType<T>,
  maxBytes: number,
) {
  const origin = process.env.APP_ORIGIN ?? 'http://localhost:3000'
  if (request.headers.get('origin') !== origin) return 403
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return 415
  if (Number(request.headers.get('content-length')) > maxBytes) return 413
  const reader = request.body?.getReader()
  if (!reader) return 400
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel()
        return 413
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    const parsed = command.safeParse(JSON.parse(text + decoder.decode()))
    return parsed.success ? parsed.data : 400
  } catch {
    return 400
  } finally {
    reader.releaseLock()
  }
}
