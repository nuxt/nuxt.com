<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'
import type { AgentFeedbackGroup } from '~~/server/utils/agent-feedback'

definePageMeta({
  layout: 'dashboard',
  middleware: 'admin'
})

useSeoMeta({ title: 'Agent feedback' })

type Status = typeof AGENT_FEEDBACK_STATUSES[number]

const STATUS_LABELS: Record<Status, string> = { new: 'New', triaged: 'Triaged', issue: 'Issue', duplicate: 'Duplicate', dismissed: 'Dismissed' }
const statusTabs: TabsItem[] = AGENT_FEEDBACK_STATUSES.map(value => ({ label: STATUS_LABELS[value], value }))
const windows = [{ label: 'Last 7 days', value: 7 }, { label: 'Last 30 days', value: 30 }, { label: 'Last 90 days', value: 90 }, { label: 'Last year', value: 365 }]
const products = [{ label: 'All products', value: 'all' }, ...AGENT_FEEDBACK_PRODUCTS.map(value => ({ label: value, value }))]

const status = ref<Status>('new')
const sinceDays = ref(30)
const product = ref<string>('all')

const { data: groups, status: fetchStatus, refresh } = await useFetch<AgentFeedbackGroup[]>('/api/admin/agent-feedback', {
  query: { status, sinceDays, product: computed(() => product.value === 'all' ? undefined : product.value), limit: 100 },
  default: () => []
})

const selectedSignature = ref<string>()
const selected = computed(() => groups.value.find(group => group.signature === selectedSignature.value))
// Follow the list on desktop: keep the selection when it is still listed, else show the first group.
watch(groups, (list) => {
  if (!list.some(group => group.signature === selectedSignature.value) && import.meta.client && window.matchMedia('(min-width: 1024px)').matches) {
    selectedSignature.value = list[0]?.signature
  }
}, { immediate: true })

const issueDraft = computed(() => selected.value && agentFeedbackIssueDraft(selected.value.report, selected.value.reports))
const issueUrl = ref('')
watch(selectedSignature, () => {
  issueUrl.value = ''
})

const toast = useToast()
const { copy } = useClipboard()
const triaging = ref<Status>()

async function triage(next: Status) {
  const group = selected.value
  if (!group) return
  triaging.value = next
  try {
    const index = groups.value.indexOf(group)
    await $fetch('/api/admin/agent-feedback/triage', {
      method: 'POST',
      body: { signature: group.signature, status: next, ...(issueUrl.value && { issueUrl: issueUrl.value.trim() }) }
    })
    toast.add({ title: `Moved ${group.reports === 1 ? '1 report' : `${group.reports} reports`} to ${STATUS_LABELS[next]}`, icon: 'i-lucide-check', color: 'success' })
    await refresh()
    // Go on to the group that took this one's place.
    selectedSignature.value = groups.value[Math.min(index, groups.value.length - 1)]?.signature
  } catch (error) {
    toast.add({ title: 'Could not update the group', description: (error as { data?: { message?: string } }).data?.message, color: 'error' })
  } finally {
    triaging.value = undefined
  }
}

const validIssueUrl = computed(() => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull|discussions)\/\d+$/.test(issueUrl.value.trim()))

function issueLabel(url: string) {
  const [, repo, number] = url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/\w+\/(\d+)$/) ?? []
  return repo ? `${repo}#${number}` : url
}

function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const VERSION_LABELS: Record<string, string> = { nuxt: 'Nuxt', nitro: 'Nitro', cli: 'Nuxt CLI', module: 'Module' }

const context = computed(() => {
  const group = selected.value
  if (!group) return []
  const { report } = group
  return [
    { label: 'Reason', value: AGENT_FEEDBACK_REASON_LABELS[report.triggerReason] },
    { label: 'Setup', value: [report.setup.mode, report.setup.builder, ...report.setup.relevantFeatures ?? []].join(', ') },
    { label: 'Outcomes', value: group.outcomes.join(', ') },
    { label: 'Nuxt versions', value: group.nuxtVersions.join(', ') },
    ...Object.entries(report.versions).filter(([name]) => name !== 'nuxt').map(([name, version]) => ({ label: VERSION_LABELS[name] ?? name, value: version })),
    { label: 'Agents', value: group.agents.join(', ') },
    { label: 'First seen', value: formatDate(group.firstAt) }
  ].filter(row => row.value)
})
</script>

<template>
  <div class="flex flex-1 min-w-0">
    <UDashboardPanel
      id="agent-feedback-list"
      :default-size="32"
      :min-size="24"
      :max-size="45"
      resizable
      :class="selected ? 'max-lg:hidden' : ''"
      :ui="{ body: 'p-0 sm:p-0 gap-0' }"
    >
      <template #header>
        <UDashboardNavbar title="Agent feedback" class="bg-default sm:px-4">
          <template #trailing>
            <UBadge :label="groups.length" color="neutral" variant="subtle" />
          </template>
        </UDashboardNavbar>
        <div class="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-default">
          <UTabs
            v-model="status"
            :items="statusTabs"
            :content="false"
            size="xs"
            class="w-full"
          />
          <USelect v-model="sinceDays" :items="windows" size="xs" variant="ghost" class="w-32" />
          <USelect v-model="product" :items="products" size="xs" variant="ghost" class="w-32" />
        </div>
      </template>

      <template #body>
        <div v-if="!groups.length" class="flex-1 grid place-items-center p-8 text-sm text-muted text-center">
          {{ fetchStatus === 'pending' ? 'Loading…' : `No ${STATUS_LABELS[status].toLowerCase()} reports in this window.` }}
        </div>
        <ul v-else class="divide-y divide-default">
          <li v-for="group in groups" :key="group.signature">
            <button
              type="button"
              class="w-full text-left px-4 py-3 flex gap-3 border-l-2 transition-colors hover:bg-elevated/50 focus-visible:bg-elevated/50 outline-none"
              :class="group.signature === selectedSignature ? 'border-primary bg-elevated/50' : 'border-transparent'"
              @click="selectedSignature = group.signature"
            >
              <span class="w-6 shrink-0 text-sm font-semibold tabular-nums text-highlighted">{{ group.reports }}</span>
              <span class="min-w-0 flex-1">
                <span class="block text-sm text-highlighted line-clamp-2">{{ group.title }}</span>
                <span class="mt-1 flex gap-2 text-xs text-muted">
                  <span class="truncate">{{ group.product }}</span>
                  <span>·</span>
                  <span class="truncate">{{ AGENT_FEEDBACK_REASON_LABELS[group.report.triggerReason] }}</span>
                  <span class="ms-auto shrink-0">{{ formatDate(group.lastAt) }}</span>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </template>
    </UDashboardPanel>

    <UDashboardPanel id="agent-feedback-detail" :class="selected ? '' : 'max-lg:hidden'">
      <template #header>
        <UDashboardNavbar class="bg-default sm:px-4" :toggle="false">
          <template #left>
            <UButton
              icon="i-lucide-arrow-left"
              color="neutral"
              variant="ghost"
              class="lg:hidden"
              aria-label="Back to the list"
              @click="selectedSignature = undefined"
            />
            <span v-if="selected" class="text-sm text-muted truncate">
              {{ selected.product }} · {{ selected.reports === 1 ? '1 report' : `${selected.reports} reports` }} · last {{ formatDate(selected.lastAt) }}
            </span>
          </template>
        </UDashboardNavbar>
      </template>

      <template #body>
        <div v-if="!selected" class="flex-1 grid place-items-center text-sm text-muted">
          Select a group to read its latest report.
        </div>
        <article v-else class="w-full max-w-3xl mx-auto">
          <h2 class="text-xl font-semibold text-highlighted text-pretty">
            {{ selected.title }}
          </h2>

          <div class="mt-4 flex flex-wrap items-center gap-2">
            <template v-if="selected.issueUrl">
              <UButton
                :to="selected.issueUrl"
                target="_blank"
                :label="`${STATUS_LABELS[selected.status]}: ${issueLabel(selected.issueUrl)}`"
                icon="i-simple-icons-github"
                color="neutral"
                variant="subtle"
                size="sm"
              />
            </template>
            <template v-else-if="status !== 'dismissed' && status !== 'triaged'">
              <UButton
                v-if="issueDraft?.url"
                :to="issueDraft.url"
                target="_blank"
                label="Draft issue"
                trailing-icon="i-lucide-arrow-up-right"
                color="neutral"
                variant="outline"
                size="sm"
              />
              <UButton
                v-else-if="issueDraft"
                label="Copy issue"
                icon="i-lucide-copy"
                color="neutral"
                variant="outline"
                size="sm"
                @click="copy(`# ${issueDraft.title}\n\n${issueDraft.body}`)"
              />
              <UFieldGroup size="sm" class="flex-1 min-w-64 max-w-sm">
                <UInput
                  v-model="issueUrl"
                  placeholder="GitHub issue URL"
                  icon="i-simple-icons-github"
                  class="flex-1"
                  aria-label="GitHub issue URL"
                />
                <UButton
                  label="Link issue"
                  color="neutral"
                  variant="outline"
                  :disabled="!validIssueUrl"
                  :loading="triaging === 'issue'"
                  @click="triage('issue')"
                />
                <UButton
                  label="Duplicate"
                  color="neutral"
                  variant="outline"
                  :disabled="!validIssueUrl"
                  :loading="triaging === 'duplicate'"
                  @click="triage('duplicate')"
                />
              </UFieldGroup>
            </template>
            <div class="flex items-center gap-1 ms-auto">
              <UButton
                v-if="status !== 'triaged'"
                label="Keep as triaged"
                icon="i-lucide-bookmark"
                color="neutral"
                variant="ghost"
                size="sm"
                :loading="triaging === 'triaged'"
                @click="triage('triaged')"
              />
              <UButton
                v-if="status !== 'dismissed'"
                label="Dismiss"
                icon="i-lucide-archive"
                color="neutral"
                variant="ghost"
                size="sm"
                :loading="triaging === 'dismissed'"
                @click="triage('dismissed')"
              />
              <UButton
                v-if="status !== 'new'"
                label="Move back to new"
                icon="i-lucide-undo-2"
                color="neutral"
                variant="ghost"
                size="sm"
                :loading="triaging === 'new'"
                @click="triage('new')"
              />
            </div>
          </div>

          <dl class="mt-6 divide-y divide-default border-t border-default text-sm">
            <div class="grid gap-1 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
              <dt class="text-muted">
                Steps to reproduce
              </dt>
              <dd>
                <ol class="list-decimal ps-4 space-y-1.5 marker:text-dimmed">
                  <li v-for="(step, i) in selected.report.steps" :key="i">
                    {{ step }}
                  </li>
                </ol>
              </dd>
            </div>
            <div class="grid gap-1 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
              <dt class="text-muted">
                What happened
              </dt>
              <dd>
                <ul class="list-disc ps-4 space-y-1.5 marker:text-dimmed">
                  <li v-for="(fact, i) in selected.report.observed" :key="i">
                    {{ fact }}
                  </li>
                </ul>
              </dd>
            </div>
            <div class="grid gap-1 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
              <dt class="text-muted">
                What was expected
              </dt>
              <dd>{{ selected.report.expected }}</dd>
            </div>
            <div v-if="selected.report.comparison" class="grid gap-1 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
              <dt class="text-muted">
                Workaround
              </dt>
              <dd>{{ selected.report.comparison }}</dd>
            </div>
            <div v-if="selected.report.docsPath" class="grid gap-1 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
              <dt class="text-muted">
                Docs page
              </dt>
              <dd>
                <ULink :to="selected.report.docsPath" target="_blank" class="text-primary">
                  {{ selected.report.docsPath }}
                </ULink>
              </dd>
            </div>
          </dl>

          <dl class="mt-2 grid grid-cols-[9rem_minmax(0,1fr)] gap-x-6 gap-y-2 border-t border-default pt-4 text-sm">
            <template v-for="row in context" :key="row.label">
              <dt class="text-muted">
                {{ row.label }}
              </dt>
              <dd class="text-default">
                {{ row.value }}
              </dd>
            </template>
          </dl>
        </article>
      </template>
    </UDashboardPanel>
  </div>
</template>
