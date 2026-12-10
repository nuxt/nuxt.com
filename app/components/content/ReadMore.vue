<script setup lang="ts">
import { Comment } from 'vue'
import { L10N_STRINGS } from '#shared/utils/l10n'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  to: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: false,
    default: ''
  }
})

const attrs = useAttrs()
const isTitleAttr = (name: string) => name.startsWith('data-l10n') || name === 'lang'
const calloutAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([name]) => !isTitleAttr(name))))
const titleAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([name]) => isTitleAttr(name))))

const slots = useSlots()
const locale = useDocsLocale()
const label = computed(() => locale.value ? L10N_STRINGS[locale.value].readMore : { before: 'Read more in ', after: '.' })

const computedTitle = computed<string>(() => props.title || createBreadcrumb(props.to))

function extractSlotText(nodes: unknown): string {
  if (typeof nodes === 'string') {
    return nodes
  }
  if (Array.isArray(nodes)) {
    return nodes.map(extractSlotText).join('')
  }
  if (nodes && typeof nodes === 'object' && 'children' in nodes) {
    if ('type' in nodes && (nodes as { type?: unknown }).type === Comment) {
      return ''
    }
    const { children } = nodes as { children?: unknown }
    if (typeof children === 'string' || Array.isArray(children)) {
      return extractSlotText(children)
    }
    if (children && typeof children === 'object' && 'default' in children && typeof (children as { default?: unknown }).default === 'function') {
      return extractSlotText((children as { default: () => unknown }).default())
    }
  }
  return ''
}

function getAriaLabel(): string {
  const custom = slots.default ? extractSlotText(slots.default()).replace(/\s+/g, ' ').trim() : ''
  return custom || `${label.value.before}${computedTitle.value}${label.value.after}`
}
</script>

<template>
  <ProseCallout icon="i-lucide-bookmark" :to="to" :aria-label="getAriaLabel()" v-bind="calloutAttrs">
    <slot mdc-unwrap="p">
      {{ label.before }}<span class="font-bold" v-bind="titleAttrs" v-text="computedTitle" />{{ label.after }}
    </slot>
  </ProseCallout>
</template>
