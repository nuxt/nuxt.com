<script setup lang="ts">
const props = defineProps<{
  id: 'development' | 'production'
  title: string
  sub: string
}>()

const icon = computed(() => props.id === 'development' ? 'i-lucide-square-terminal' : 'i-lucide-app-window')
</script>

<template>
  <section
    :id="props.id"
    class="relative scroll-mt-24 pt-12 pb-6 lg:pt-20 lg:pb-8"
  >
    <div class="relative flex flex-col items-center text-center">
      <!-- Where the spine starts: a short fade into a point, then a primary run into the tag -->
      <div aria-hidden="true" class="hidden flex-col items-center lg:flex">
        <span class="-mt-12 h-12 w-px bg-linear-to-b from-transparent to-primary/50" />
        <span class="grid size-[11px] place-items-center rounded-full border border-primary/50 bg-default">
          <span class="size-[5px] rounded-full bg-primary" />
        </span>
        <span class="h-12 w-px bg-linear-to-b from-primary to-(--ui-border)" />
      </div>

      <AgentsLabH4Tag :label="props.id" :icon="icon" class="relative z-10">
        <AgentsLabH4Scramble :text="props.id" />
      </AgentsLabH4Tag>

      <div class="relative z-10 mt-8 flex max-w-full flex-col items-center bg-default px-4 py-2 sm:px-8 lg:mt-10">
        <h2 class="font-heading text-[36px]/[1.05] font-medium tracking-[-0.03em] text-balance text-highlighted sm:text-[56px]/[1.05]">
          {{ props.title }}
        </h2>
        <p class="max-w-[44ch] pt-4 text-[17px]/[1.6] text-pretty text-muted sm:text-[18px]/[1.6]">
          {{ props.sub }}
        </p>
      </div>
    </div>
  </section>
</template>
