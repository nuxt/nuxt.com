<script setup lang="ts">
definePageMeta({
  heroBackground: false
})

useSeoMeta({
  title: 'Agent feedback',
  description: 'Review, edit and send a Nuxt feedback report your coding agent prepared.',
  robots: 'noindex'
})

const toast = useToast()

// The report is in the fragment, which browsers never send to a server: the page is rendered without it
// (with a skeleton of the same size) and only the browser decodes it.
const draft = ref<AgentFeedbackReport | null>(null)
const status = ref<'loading' | 'missing' | 'invalid' | 'editing' | 'sending' | 'sent' | 'discarded'>('loading')
const decodeError = ref('')
const similarReports = ref(1)
const redactedCount = ref(0)
/** The agent's draft after redaction, for Reset. */
const original = ref<AgentFeedbackReport | null>(null)
const similar = ref<{ title: string, number: number, repo: string, url: string, comments: number }[]>([])

function readReport(hash: string) {
  const encoded = new URLSearchParams(hash.slice(1)).get('report')
  if (!encoded) {
    status.value = 'missing'
    return
  }
  const result = decodeAgentFeedbackReport(encoded)
  if ('error' in result) {
    decodeError.value = result.error
    status.value = 'invalid'
    return
  }
  // Redact before anything renders, so private data the agent left in is never shown or sent.
  const { report, redactions } = redactPrivateData(result.report)
  draft.value = structuredClone(report)
  original.value = structuredClone(report)
  redactedCount.value = redactions.length
  status.value = 'editing'

  // Once, for the title the agent wrote: never blocks or moves the form, it renders below it.
  $fetch('/api/agent-feedback/similar', { query: { title: report.title, product: report.product } })
    .then(({ issues }) => { similar.value = issues })
    .catch(() => {})
}

const nuxtApp = useNuxtApp()
const router = useRouter()
onMounted(() => {
  // A prerendered page opened with a fragment hydrates at its rendered path, and Nuxt restores the fragment only
  // once hydration resolves: read it then, from the router, which has it before the address bar does.
  if (nuxtApp.isHydrating) nuxtApp.hooks.hookOnce('app:suspense:resolve', () => readReport(router.currentRoute.value.hash))
  else readReport(location.hash)
})

const privacy = computed(() => draft.value ? findPrivacyIssues(draft.value) : [])
// Lengths are capped by the inputs, so an empty entry is the only thing an edit can break; the API checks the rest.
const validationErrors = computed(() => Object.entries(FIELD_LABELS)
  .filter(([key]) => [draft.value?.[key as keyof AgentFeedbackReport]].flat().some(value => typeof value === 'string' && !value.trim()))
  .map(([, label]) => `${label}: fill in or remove the empty entry`))
const canSend = computed(() => status.value === 'editing' && !validationErrors.value.length)

const FIELD_LABELS: Record<string, string> = {
  title: 'Summary',
  steps: 'Steps to reproduce',
  observed: 'What happened',
  expected: 'What was expected',
  comparison: 'Workaround'
}

const PRODUCT_LABELS: Record<typeof AGENT_FEEDBACK_PRODUCTS[number], string> = {
  'nuxt': 'Nuxt',
  'nuxt-cli': 'Nuxt CLI',
  'nitro': 'Nitro',
  'module': 'Module',
  'docs': 'Documentation',
  'mcp': 'Nuxt MCP server',
  'nuxi': 'Nuxi'
}

const VERSION_LABELS: Record<string, string> = { nuxt: 'Nuxt', nitro: 'Nitro', cli: 'Nuxt CLI', module: 'Module' }

/** What is sent besides the fields above, without the values the environment did not expose. */
const attached = computed(() => {
  if (!draft.value) return []
  const r = draft.value
  const known = (value: string) => value && value !== 'unknown'
  return [
    { label: 'About', value: r.module ?? PRODUCT_LABELS[r.product] },
    { label: 'Reason', value: AGENT_FEEDBACK_REASON_LABELS[r.triggerReason] },
    ...Object.entries(r.versions).filter(([, v]) => v).map(([k, v]) => ({ label: VERSION_LABELS[k] ?? k, value: v! })),
    { label: 'Setup', value: [r.setup.mode, r.setup.builder, ...(r.setup.relevantFeatures ?? [])].filter(known).join(', ') },
    { label: 'Outcome', value: `${r.frequency === 'reproduced' ? 'Reproduced' : 'Seen once'}, ${r.outcome.replace('-', ' ')}` },
    ...(r.docsPath ? [{ label: 'Docs page', value: r.docsPath }] : []),
    { label: 'Agent', value: [r.agent, r.agentVersion].filter(known).join(' ') || 'unknown' },
    ...(known(r.model) ? [{ label: 'Model', value: [r.model, r.reasoningEffort].filter(known).join(', ') }] : [])
  ]
})

const nuxiMood = computed<NuxiMood>(() => ({ sent: 'happy', discarded: 'idle', missing: 'confused', invalid: 'confused', sending: 'thinking' } as Partial<Record<typeof status.value, NuxiMood>>)[status.value] ?? 'happy')

const LISTS = [
  { key: 'steps', label: 'Steps to reproduce', item: 'Reproduction step', add: 'Add step', max: 4, maxlength: 240 },
  { key: 'observed', label: 'What happened', item: 'Observed result', add: 'Add fact', max: 3, maxlength: 160 }
] as const

async function focusField(selector: string) {
  await nextTick()
  document.querySelector<HTMLTextAreaElement>(selector)?.focus()
}

/** Adds an empty entry and puts the cursor in it. */
function addTo(list: string[], label: string) {
  list.push('')
  focusField(`textarea[aria-label="${label} ${list.length}"]`)
}

function addWorkaround() {
  draft.value!.comparison = ''
  focusField('textarea[aria-labelledby="af-comparison"]')
}

const edited = computed(() => !!draft.value && !!original.value && JSON.stringify(draft.value) !== JSON.stringify(original.value))

function reset() {
  if (original.value) draft.value = structuredClone(toRaw(original.value))
}

function flagged(field: string) {
  return privacy.value.some(finding => finding.field === field)
}

/** Reads as plain text at rest; a soft fill on hover and focus shows it is editable. */
function field(name: string, heading = false) {
  return [
    'w-full rounded-md px-2.5 py-1.5 bg-transparent ring ring-inset ring-transparent outline-none resize-none [field-sizing:content] transition-[box-shadow,background-color] duration-150',
    'hover:bg-elevated/50 focus:bg-elevated/70 focus:ring-primary/40',
    // `md:` sizes override the defaults Nuxt UI adds at that breakpoint.
    heading ? 'text-xl md:text-2xl font-semibold text-highlighted leading-snug' : 'text-sm md:text-sm leading-6 md:leading-6 text-default',
    flagged(name) && 'bg-warning/10 ring-warning/40 hover:bg-warning/15 focus:ring-warning/60'
  ].filter(Boolean).join(' ')
}

const done = computed(() => status.value === 'sent' || status.value === 'discarded')

const sparkles = ref(false)

/** Nuxi grows from the header into the confirmation while the form fades out; instant without the API or with reduced motion. */
async function finish(update: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  await document.startViewTransition(async () => {
    update()
    await nextTick()
  }).finished
}

async function send() {
  if (!draft.value || !canSend.value) return
  status.value = 'sending'
  try {
    const { reports } = await $fetch('/api/agent-feedback', { method: 'POST', body: redactPrivateData(draft.value).report })
    finish(() => {
      similarReports.value = reports
      status.value = 'sent'
    }).then(() => { sparkles.value = true })
    // Drop the report from the address bar and history now that it is sent.
    history.replaceState(null, '', location.pathname)
  } catch (error) {
    status.value = 'editing'
    const statusCode = (error as { statusCode?: number }).statusCode
    toast.add({
      title: statusCode === 429 ? 'Too many reports today' : 'Failed to send feedback',
      description: statusCode === 429 ? 'Thank you! Try again tomorrow.' : statusCode === 400 ? 'The report does not match the format. Ask your agent to run `nuxt feedback` again.' : 'Please try again later',
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  }
}

function discard() {
  finish(() => {
    status.value = 'discarded'
    draft.value = null
  })
  history.replaceState(null, '', location.pathname)
}
</script>

<template>
  <UContainer class="max-w-6xl py-10 sm:py-14">
    <header :class="done ? 'flex flex-col items-center py-16 sm:py-24 text-center' : 'pb-8 border-b border-default'">
      <span v-if="done" class="relative mb-6 text-primary [view-transition-name:af-nuxi]">
        <AgentNuxiIcon :mood="nuxiMood" :interactive="false" class="w-24 h-auto" />
        <FeedbackSparkles :show="sparkles" class="scale-150" />
      </span>
      <div class="min-w-0 max-w-3xl" :class="done ? '[view-transition-name:af-done]' : '[view-transition-name:af-text]'">
        <p v-if="!done" class="flex items-center gap-2 text-sm text-muted">
          <AgentNuxiIcon :mood="nuxiMood" :interactive="false" class="w-6 h-auto shrink-0 text-primary [view-transition-name:af-nuxi]" />
          Agent feedback
        </p>
        <h1 class="text-3xl sm:text-4xl font-semibold tracking-tight text-highlighted" :class="!done && 'mt-2'">
          {{ status === 'sent' ? 'Report sent' : status === 'discarded' ? 'Report discarded' : 'Review before sending' }}
        </h1>
        <!-- One reserved line on wide screens, so the font swap moves nothing below. -->
        <p class="mt-2 sm:min-h-6 text-muted text-pretty">
          <template v-if="status === 'sent'">
            {{ similarReports > 1 ? `${similarReports} people have now reported this problem.` : 'Thank you! The Nuxt team reviews agent feedback every week.' }} You can close this tab.
          </template>
          <template v-else-if="status === 'discarded'">
            Nothing was sent. You can close this tab.
          </template>
          <template v-else>
            Your coding agent drafted this report and removed what looked private. Click any text to edit it. Nothing is sent until you choose to.
          </template>
        </p>
      </div>
    </header>

    <div v-if="status === 'loading'" class="grid gap-12 pt-8 lg:grid-cols-[minmax(0,1fr)_16rem]" aria-busy="true">
      <div class="space-y-6">
        <USkeleton class="h-8 w-3/4" />
        <div v-for="n in 3" :key="n" class="grid gap-3 sm:grid-cols-[9rem_1fr] pt-6 border-t border-default">
          <USkeleton class="h-4 w-24" />
          <div class="space-y-2">
            <USkeleton class="h-5 w-full" />
            <USkeleton class="h-5 w-2/3" />
          </div>
        </div>
      </div>
      <div class="space-y-3">
        <USkeleton class="h-9 w-full" />
        <USkeleton class="h-4 w-2/3 mb-6" />
        <USkeleton v-for="n in 6" :key="n" class="h-4 w-full" />
      </div>
    </div>

    <div v-else-if="status === 'missing' || status === 'invalid'" class="pt-10 flex items-start gap-4 max-w-xl">
      <AgentNuxiIcon mood="confused" :interactive="false" class="w-12 h-auto shrink-0 text-primary" />
      <div>
        <p class="font-medium text-highlighted">
          {{ status === 'missing' ? 'No report to review' : 'This report could not be read' }}
        </p>
        <p class="mt-1 text-muted text-pretty whitespace-pre-line">
          <template v-if="status === 'invalid'">
            {{ decodeError }}
          </template>
          <template v-else>
            This page opens with a report your coding agent prepared with <code class="text-default">npx nuxt feedback</code>.
          </template>
        </p>
      </div>
    </div>

    <form v-else-if="draft && (status === 'editing' || status === 'sending')" class="grid gap-12 pt-8 [view-transition-name:af-form] lg:grid-cols-[minmax(0,1fr)_16rem] [font-variant-ligatures:none]" @submit.prevent="send">
      <div class="min-w-0">
        <UTextarea
          v-model="draft.title"
          aria-label="Summary"
          variant="none"
          :rows="1"
          autoresize
          :maxlength="100"
          class="w-full -mx-2.5"
          :ui="{ base: field('title', true) }"
        />

        <dl class="mt-6 divide-y divide-default border-t border-default">
          <div v-for="list in LISTS" :key="list.key" class="grid gap-2 py-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
            <dt class="text-sm/6 text-muted sm:pt-1.5">
              {{ list.label }}
            </dt>
            <dd>
              <component :is="list.key === 'steps' ? 'ol' : 'ul'" class="space-y-1.5">
                <li v-for="(_, i) in draft[list.key]" :key="`${list.key}-${i}`" class="group flex gap-2 items-start">
                  <span class="pt-1.5 w-4 shrink-0 text-sm/6 text-dimmed tabular-nums">{{ list.key === 'steps' ? `${i + 1}.` : '•' }}</span>
                  <UTextarea
                    v-model="draft[list.key][i]"
                    :aria-label="`${list.item} ${i + 1}`"
                    variant="none"
                    autoresize
                    :rows="1"
                    :maxlength="list.maxlength"
                    class="flex-1 min-w-0"
                    :ui="{ base: field(`${list.key}.${i}`) }"
                  />
                  <UButton
                    v-if="draft[list.key].length > 1"
                    icon="i-lucide-x"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    class="mt-1 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    :aria-label="`Remove ${list.item.toLowerCase()} ${i + 1} from report`"
                    @click="draft[list.key].splice(i, 1)"
                  />
                </li>
              </component>
              <UButton
                v-if="draft[list.key].length < list.max"
                :label="list.add"
                icon="i-lucide-plus"
                color="neutral"
                variant="link"
                size="sm"
                class="mt-1 ml-4 text-muted"
                @click="addTo(draft[list.key], list.item)"
              />
            </dd>
          </div>

          <div class="grid gap-2 py-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
            <dt id="af-expected" class="text-sm/6 text-muted sm:pt-1.5">
              What was expected
            </dt>
            <dd class="pl-6 pr-8">
              <UTextarea
                v-model="draft.expected"
                aria-labelledby="af-expected"
                variant="none"
                autoresize
                :rows="1"
                :maxlength="200"
                class="w-full"
                :ui="{ base: field('expected') }"
              />
            </dd>
          </div>

          <div v-if="draft.comparison !== undefined" class="group grid gap-2 py-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
            <dt id="af-comparison" class="text-sm/6 text-muted sm:pt-1.5">
              Workaround
            </dt>
            <dd class="flex gap-2 items-start pl-6">
              <UTextarea
                v-model="draft.comparison"
                aria-labelledby="af-comparison"
                variant="none"
                autoresize
                :rows="1"
                :maxlength="180"
                class="flex-1 min-w-0"
                :ui="{ base: field('comparison') }"
              />
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                size="xs"
                class="mt-1 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                aria-label="Remove workaround from report"
                @click="draft.comparison = undefined"
              />
            </dd>
          </div>
        </dl>
        <UButton
          v-if="draft.comparison === undefined"
          label="Add a workaround you found"
          icon="i-lucide-plus"
          color="neutral"
          variant="link"
          size="sm"
          class="mt-1 sm:ml-[10.5rem] text-muted"
          @click="addWorkaround"
        />

        <p v-if="validationErrors.length" class="mt-4 text-sm text-warning whitespace-pre-line">
          {{ validationErrors.join('\n') }}
        </p>
      </div>

      <aside class="space-y-8 text-sm lg:sticky lg:top-24 lg:self-start">
        <div>
          <UButton
            label="Send feedback"
            trailing-icon="i-lucide-arrow-right"
            size="lg"
            block
            :ui="{ base: 'justify-center', trailingIcon: 'ms-0' }"
            :loading="status === 'sending'"
            :disabled="!canSend"
            @click="send"
          />
          <div class="mt-2 flex items-center justify-between gap-2">
            <UButton
              label="Discard"
              color="neutral"
              variant="link"
              size="sm"
              class="px-0 text-muted"
              :disabled="status !== 'editing'"
              @click="discard"
            />
            <UButton
              v-if="edited"
              label="Reset to the agent's draft"
              icon="i-lucide-undo-2"
              color="neutral"
              variant="link"
              size="sm"
              class="px-0 text-muted"
              @click="reset"
            />
          </div>
        </div>

        <div>
          <h2 class="font-medium text-highlighted">
            Sent with the report
          </h2>
          <dl class="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            <template v-for="row in attached" :key="row.label">
              <dt class="text-muted">
                {{ row.label }}
              </dt>
              <dd class="text-default break-words">
                {{ row.value }}
              </dd>
            </template>
          </dl>
          <p class="mt-4 flex gap-2 text-muted text-pretty">
            <UIcon :name="privacy.length ? 'i-lucide-shield-alert' : 'i-lucide-shield-check'" class="size-4 shrink-0 mt-0.5" :class="privacy.length ? 'text-warning' : 'text-primary'" />
            <span>
              <template v-if="privacy.length">
                {{ privacy.length }} {{ privacy.length === 1 ? 'detail' : 'details' }} you typed will be replaced with a placeholder.
              </template>
              <template v-else-if="redactedCount">
                {{ redactedCount }} private {{ redactedCount === 1 ? 'detail was' : 'details were' }} replaced with placeholders. Nothing else is attached.
              </template>
              <template v-else>
                No project files, logs or machine data.
              </template>
            </span>
          </p>
        </div>

        <div v-if="similar.length">
          <h2 class="font-medium text-highlighted">
            May already be reported
          </h2>
          <p class="mt-1 text-muted">
            A 👍 on a matching issue helps as much as a report.
          </p>
          <ul class="mt-3 space-y-2.5">
            <li v-for="issue in similar" :key="issue.url">
              <ULink :to="issue.url" target="_blank" class="group/issue flex gap-2">
                <UIcon name="i-lucide-circle-dot" class="size-4 shrink-0 mt-0.5 text-success" />
                <span class="min-w-0">
                  <span class="block text-default line-clamp-2 group-hover/issue:text-highlighted group-hover/issue:underline underline-offset-2">{{ issue.title }}</span>
                  <span class="block text-xs text-dimmed tabular-nums">{{ issue.repo }}#{{ issue.number }}</span>
                </span>
              </ULink>
            </li>
          </ul>
        </div>
      </aside>
    </form>
  </UContainer>
</template>

<style>
::view-transition-group(af-nuxi) {
  animation-duration: 0.5s;
  animation-timing-function: cubic-bezier(0.23, 1, 0.32, 1);
}

/* The small icon would blur as it scales up: hand over to the large one right away. */
::view-transition-old(af-nuxi) {
  animation: af-fade-out 0.15s both;
}

::view-transition-old(af-text),
::view-transition-old(af-form) {
  animation: af-fade-out 0.2s ease-in both;
}

::view-transition-old(af-form) {
  transform-origin: top;
  animation-name: af-sink;
}

::view-transition-new(af-done) {
  animation: af-rise 0.45s 0.15s cubic-bezier(0.2, 0, 0, 1) both;
}

@keyframes af-fade-out {
  to { opacity: 0; }
}

@keyframes af-sink {
  to { opacity: 0; transform: translateY(12px) scale(0.98); filter: blur(4px); }
}

@keyframes af-rise {
  from { opacity: 0; transform: translateY(12px); filter: blur(4px); }
}
</style>
