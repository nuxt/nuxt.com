export interface QueryParamOptions<T> {
  /** Value that is left out of the URL. */
  default?: T
  /** Params removed when this one changes, such as the page of a list. */
  resets?: string[]
}

/**
 * A query param as a writable ref. Writing it replaces the current route: a location with
 * only `query` keeps the other params and the hash.
 */
export function useQueryParam<T extends string | number | null | undefined>(key: string, parse: (value: string | undefined) => T, options: QueryParamOptions<T> = {}) {
  const route = useRoute()
  const router = useRouter()

  return computed<T>({
    get: () => parse(queryValue(route.query[key])),
    set: (value) => {
      const query: Record<string, string[] | undefined> = Object.fromEntries((options.resets ?? []).map(name => [name, undefined]))
      query[key] = value === options.default ? undefined : toQueryValue(value?.toString())
      router.replace({ query })
    }
  })
}
