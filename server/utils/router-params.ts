import { createError, getRouterParams, type RequestEvent } from 'nuxt/server'

/**
 * The route's params, checked by `validate` (a Zod `.parse`, for instance). `nuxt/server` validates the query and
 * the body but not params; a param `validate` rejects is a 400, as h3's `getValidatedRouterParams` answered.
 */
export async function getValidatedParams<T>(event: Pick<RequestEvent, 'context'>, validate: (params: Record<string, string | undefined>) => T | Promise<T>): Promise<T> {
  try {
    return await validate(getRouterParams(event, { decode: true }))
  } catch (cause) {
    // Like `getValidatedQuery` and `readValidatedBody`, the schema's issues go in `data` so callers see which param failed.
    throw createError({ status: 400, statusText: 'Bad Request', message: 'Invalid route params', data: { issues: (cause as { issues?: unknown })?.issues }, cause })
  }
}
