<script setup lang="ts">
defineProps<{
  label: string
  items: { label: string }[]
}>()

const active = defineModel<number>({ required: true })
const name = useId()
const mounted = useMounted()
</script>

<template>
  <fieldset
    :disabled="!mounted"
    class="flex shrink-0 gap-0.5 rounded-[10px] border border-default bg-muted p-[3px] font-mono text-[11px]/none disabled:pointer-events-none sm:text-xs"
  >
    <legend class="sr-only">
      {{ label }}
    </legend>
    <label
      v-for="(item, i) in items"
      :key="item.label"
      class="grid h-8 cursor-pointer place-items-center rounded-[6px] px-2.5 font-medium whitespace-nowrap tabular-nums motion-safe:transition-colors has-focus-visible:outline-2 has-focus-visible:outline-primary sm:px-3"
      :class="active === i ? 'bg-inverted text-inverted shadow-sm' : 'text-muted hover:bg-inverted/10 hover:text-highlighted'"
    >
      <input v-model="active" type="radio" :name="name" :value="i" class="sr-only">
      {{ item.label }}
    </label>
  </fieldset>
</template>
