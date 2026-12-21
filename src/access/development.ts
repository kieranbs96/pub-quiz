// Explicit allow-list for this checkout. Do not infer write permission from a branch name alone.
export function assertDevelopment(env: NodeJS.ProcessEnv, direct = false) {
  const url = direct ? env.DATABASE_URL_UNPOOLED : env.DATABASE_URL
  const host = `ep-green-cake-bjuinlth${direct ? '' : '-pooler'}.c-3.eu-west-2.aws.neon.tech`
  if (
    env.NEON_BRANCH !== 'development' ||
    env.NEON_BRANCH_ID !== 'br-frosty-mud-bj8wwb2x' ||
    !url ||
    new URL(url).hostname !== host
  ) {
    throw new Error('Guest access writes require the approved development endpoint')
  }
  return url
}
