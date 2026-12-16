<script setup lang="ts">
defineProps<{
  items: { label: string, icon: string, detail: string }[]
}>()

const active = defineModel<number>({ required: true })
</script>

<template>
  <UTabs
    :model-value="String(active)"
    :items="items"
    :unmount-on-hide="false"
    variant="link"
    size="sm"
    class="@container gap-0"
    :ui="{
      list: 'mb-0 h-10 items-center border-(--hair) bg-muted p-0 @max-[440px]:h-14',
      trigger: 'h-full grow cursor-pointer rounded-none not-last-of-type:border-e border-(--hair) px-2 data-[state=active]:bg-default data-[state=active]:text-highlighted data-[state=inactive]:text-toned hover:data-[state=inactive]:bg-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @min-[440px]:grow-0 @min-[440px]:border-e @min-[440px]:px-4',
      leadingIcon: 'hidden size-3.5 group-data-[state=active]:text-green-700 @min-[440px]:block dark:group-data-[state=active]:text-primary',
      indicator: 'pointer-events-none z-10 h-0.5 rounded-none transition-none',
      content: 'rounded-none focus-visible:-outline-offset-2'
    }"
    @update:model-value="active = Number($event)"
  >
    <template #default="{ item }">
      <span class="flex flex-col items-center gap-0.5">
        {{ item.label }}
        <span class="font-mono text-[10px] font-normal text-muted @min-[440px]:sr-only">{{ item.detail }}</span>
      </span>
    </template>
    <template #list-trailing>
      <span aria-hidden="true" class="ms-auto hidden pe-4 font-mono text-[11px] text-muted @min-[440px]:block">{{ items[active]!.detail }}</span>
    </template>
    <template #content="{ index }">
      <slot :index="index" />
    </template>
  </UTabs>
</template>
