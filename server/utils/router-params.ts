import type { z } from 'zod'
import { createError, getRouterParams, type RequestEvent } from 'nuxt/server'

/** The route's params checked by `schema`: `nuxt/server` validates the query and body, not params. */
export function getValidatedParams<S extends z.ZodType>(event: Pick<RequestEvent, 'context'>, schema: S) {
  const { success, data, error } = schema.safeParse(getRouterParams(event, { decode: true }))
  if (!success) throw createError({ status: 400, message: 'Invalid route params', data: { issues: error.issues } })
  return data
}
