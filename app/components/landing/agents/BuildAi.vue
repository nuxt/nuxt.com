<script setup lang="ts">
const NuxtLink = resolveComponent('NuxtLink')
const { open: openNuxi } = useNuxtAgent()

const cards = [
  {
    id: 'template',
    title: 'AI Chatbot template',
    description: 'Start with sign-in, chat history and the AI SDK.',
    to: '/templates/nuxt-ui-chat',
    target: undefined,
    link: 'See the template',
    icon: 'i-lucide-layout-template',
    linkIcon: 'i-lucide-arrow-right'
  },
  {
    id: 'components',
    title: 'Nuxt UI chat components',
    description: 'Show which tools the assistant calls and what they return.',
    to: 'https://ui.nuxt.com/docs/components/chat-messages',
    target: '_blank',
    link: 'See the components',
    icon: 'i-lucide-messages-square',
    linkIcon: 'i-lucide-arrow-up-right'
  },
  {
    id: 'nuxi',
    title: 'Nuxi',
    description: 'Meet the assistant we built with Nuxt and Nuxt UI.',
    to: undefined,
    target: undefined,
    link: 'Ask Nuxi',
    icon: 'i-custom-nuxi',
    linkIcon: 'i-lucide-arrow-right'
  }
]
</script>

<template>
  <section class="relative">
    <div class="grid max-lg:divide-y max-lg:divide-(--hair) lg:grid-cols-3 lg:gap-12">
      <article v-for="card in cards" :key="card.id" class="group relative flex min-w-0 flex-col max-lg:py-5 max-lg:first:pt-0 max-lg:last:pb-0">
        <div class="hidden w-full max-w-[420px] mask-b-from-65% lg:block" aria-hidden="true">
          <div class="flex h-48 flex-col gap-3 rounded-xl border border-(--hair) p-4 transition-colors group-hover:border-accented">
            <div v-if="card.id !== 'components'" class="ms-auto inline-flex h-8 items-center rounded-xl rounded-br-sm bg-inverted/5 px-3 text-xs text-highlighted">
              {{ card.id === 'nuxi' ? 'How does useFetch cache data?' : 'Summarize my notes from today' }}
            </div>

            <div v-if="card.id === 'components'" class="flex flex-col gap-1.5">
              <div class="flex h-7 items-center gap-2 rounded-[7px] border border-(--hair) px-2 font-mono text-[11px]/none text-muted">
                <UIcon name="i-lucide-chevron-right" class="size-3" />
                Reasoning
                <span class="ms-auto text-dimmed">done</span>
              </div>
              <div class="flex h-7 items-center gap-2 rounded-[7px] border border-primary/30 bg-primary/5 px-2 font-mono text-[11px]/none text-primary">
                <UIcon name="i-lucide-wrench" class="size-3" />
                search-products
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

            <div class="mt-auto flex h-9 items-center gap-3 rounded-[8px] border border-(--hair) ps-3 pe-1">
              <span class="truncate text-[11px] text-dimmed">{{ card.id === 'nuxi' ? 'Ask Nuxi…' : 'Message' }}</span>
              <span class="ms-auto grid size-7 shrink-0 place-items-center rounded-[6px] bg-inverted text-inverted">
                <UIcon name="i-lucide-arrow-up" class="size-3.5" />
              </span>
            </div>
          </div>
        </div>

        <div class="flex flex-1 flex-col lg:mt-5">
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
          <component
            :is="card.to ? NuxtLink : 'button'"
            :to="card.to"
            :target="card.target"
            :rel="card.target ? 'noopener' : undefined"
            :type="card.to ? undefined : 'button'"
            class="mt-3 inline-flex cursor-pointer items-center gap-1 self-start text-sm font-medium text-highlighted transition-colors after:absolute after:inset-0 after:rounded-xl group-hover:text-primary focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-primary"
            @click="card.to ? undefined : openNuxi()"
          >
            {{ card.link }}
            <UIcon
              :name="card.linkIcon"
              class="size-4 transition-transform group-hover:translate-x-0.5"
            />
          </component>
        </div>
      </article>
    </div>
  </section>
</template>
