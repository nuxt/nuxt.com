<script setup lang="ts">
defineProps<{ bare?: boolean }>()

const NuxtLink = resolveComponent('NuxtLink')
const { open: openNuxi } = useNuxtAgent()

const cards = [
  {
    id: 'template',
    title: 'AI Chatbot template',
    description: 'A chat app with auth and history, built with the AI SDK and Nuxt UI.',
    to: '/templates/nuxt-ui-chat',
    target: undefined,
    link: 'See the template',
    icon: 'i-lucide-layout-template',
    linkIcon: 'i-lucide-arrow-right'
  },
  {
    id: 'components',
    title: 'Nuxt UI chat components',
    description: 'Messages, prompts, reasoning and tool calls.',
    to: 'https://ui.nuxt.com/docs/components/chat-messages',
    target: '_blank',
    link: 'See the components',
    icon: 'i-lucide-messages-square',
    linkIcon: 'i-lucide-arrow-up-right'
  },
  {
    id: 'nuxi',
    title: 'Nuxi',
    description: 'The assistant on nuxt.com, built with Nuxt and the Nuxt UI chat components.',
    to: undefined,
    target: undefined,
    link: 'Ask Nuxi',
    icon: 'i-custom-nuxi',
    linkIcon: 'i-lucide-arrow-right'
  }
]
</script>

<template>
  <AgentsLabH4Section
    id="build-ai"
    label="build-ai"
    title="Build AI features with Nuxt"
    lede="A template, the components and the assistant that runs on nuxt.com."
    :pair="false"
    :headless="bare"
  >
    <div class="grid gap-4 lg:grid-cols-3">
      <component
        :is="card.to ? NuxtLink : 'button'"
        v-for="card in cards"
        :key="card.id"
        :to="card.to"
        :target="card.target"
        :rel="card.target ? 'noopener' : undefined"
        :type="card.to ? undefined : 'button'"
        class="group text-left cursor-pointer flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--hair,var(--ui-border))] bg-default transition-colors hover:border-accented focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        @click="card.to ? undefined : openNuxi()"
      >
        <!-- A chat preview: what each piece looks like in an app -->
        <div class="relative h-[212px] border-b border-(--hair) bg-muted/40 px-5 pt-5" aria-hidden="true">
          <div class="preview flex h-full flex-col gap-3 rounded-t-[10px] border border-b-0 border-(--hair) bg-default p-4">
            <div v-if="card.id !== 'components'" class="ms-auto inline-flex h-7 max-w-[70%] items-center truncate rounded-[9px] bg-elevated px-2.5 text-[12px] text-highlighted">
              {{ card.id === 'nuxi' ? 'How do I fetch data?' : card.id === 'template' ? 'Plan a weekend in Lyon' : 'Find a linen shirt' }}
            </div>

            <div v-if="card.id === 'components'" class="flex flex-col gap-1.5">
              <div class="flex h-7 items-center gap-2 rounded-[7px] border border-(--hair) px-2 font-mono text-[11px]/none text-muted">
                <UIcon name="i-lucide-chevron-right" class="size-3" />
                Reasoning
                <span class="ms-auto text-dimmed">done</span>
              </div>
              <div class="flex h-7 items-center gap-2 rounded-[7px] border border-primary/30 bg-primary/5 px-2 font-mono text-[11px]/none text-primary">
                <UIcon name="i-lucide-wrench" class="size-3" />
                search_products
                <UIcon name="i-lucide-loader-circle" class="ms-auto size-3 motion-safe:animate-spin" />
              </div>
            </div>

            <div class="flex gap-2.5">
              <AgentNuxiIcon v-if="card.id === 'nuxi'" class="size-6 shrink-0 text-primary" :interactive="false" />
              <div class="flex flex-1 flex-col gap-2 pt-1.5">
                <span class="h-1.5 w-[88%] rounded-full bg-accented" />
                <span class="h-1.5 w-[64%] rounded-full bg-accented" />
                <div v-if="card.id === 'nuxi'" class="mt-1 flex gap-1.5 font-mono text-[10px]/none text-muted">
                  <span class="rounded-[5px] border border-(--hair) px-1.5 py-1">docs</span>
                  <span class="rounded-[5px] border border-(--hair) px-1.5 py-1">modules</span>
                </div>
                <span v-else-if="card.id === 'template'" class="h-1.5 w-[44%] rounded-full bg-accented" />
              </div>
            </div>

            <div class="mt-auto flex h-9 items-center gap-3 rounded-[8px] border border-(--hair) bg-elevated/50 ps-3 pe-1">
              <span class="truncate text-[11px] text-dimmed">{{ card.id === 'nuxi' ? 'Ask Nuxi…' : 'Message' }}</span>
              <span class="ms-auto grid size-7 shrink-0 place-items-center rounded-[6px] bg-inverted text-inverted">
                <UIcon name="i-lucide-arrow-up" class="size-3.5" />
              </span>
            </div>
          </div>
        </div>

        <!-- Body: identical grid across cards -->
        <div class="flex flex-1 flex-col p-5">
          <div class="flex items-center gap-2">
            <UIcon
              :name="card.icon"
              class="size-4 shrink-0 text-muted"
            />
            <h3 class="font-heading text-[18px] font-medium tracking-[-0.01em] text-highlighted">
              {{ card.title }}
            </h3>
          </div>
          <p class="mt-2 flex-1 text-[14px]/[1.6] text-muted">
            {{ card.description }}
          </p>
          <span class="mt-6 inline-flex items-center gap-1 text-[14px] font-medium text-primary">
            {{ card.link }}
            <UIcon
              :name="card.linkIcon"
              class="size-4 transition-transform group-hover:translate-x-0.5"
            />
          </span>
        </div>
      </component>
    </div>
  </AgentsLabH4Section>
</template>
