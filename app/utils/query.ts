import type { LocationQueryValue } from 'vue-router'

/** First value of a query param. The router gives each value as an array. */
export function queryValue(value: LocationQueryValue | LocationQueryValue[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value) ?? undefined
}

/** A query value for a location. An empty value is left out of the URL. */
export function toQueryValue(value: string | null | undefined): string[] | undefined {
  return value ? [value] : undefined
}
