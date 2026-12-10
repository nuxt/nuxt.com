import { trace, type Tracer } from '@opentelemetry/api'

/**
 * Tracer for comarkContent's parse/cache/source spans. Without a registered tracer provider, the spans are dropped.
 */
export function contentTracer(): Tracer | undefined {
  if (import.meta.dev) return undefined
  return trace.getTracer('comark-content')
}
