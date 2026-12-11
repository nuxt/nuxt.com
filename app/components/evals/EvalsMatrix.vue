<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'

export interface MatrixModel {
  model: string
  evals: { evalPath: string, notAvailable?: boolean, result: { success: boolean } }[]
}

const props = defineProps<{
  rows: MatrixModel[]
}>()

const hoveredModel = defineModel<string | null>('hoveredModel', { default: null })

// Every shown model against every eval, grouped by category
const matrix = computed(() => {
  const rows = props.rows
  const paths = [...new Set(rows.flatMap(r => r.evals.map(e => e.evalPath)))].sort()
  const groups = EVAL_CATEGORIES
    .map(category => ({ category, paths: paths.filter(path => getEvalCategory(path) === category) }))
    .filter(group => group.paths.length)

  // Column where each group starts, for keyboard navigation across groups
  const offsets = groups.map((_, i) => groups.slice(0, i).reduce((sum, group) => sum + group.paths.length, 0))

  return {
    groups,
    offsets,
    columns: paths.length,
    rows: rows.map((row) => {
      const byPath = Object.fromEntries(row.evals.map(e => [e.evalPath, e]))
      const cells = groups.map(group => group.paths.map((path) => {
        const e = byPath[path]
        if (!e || e.notAvailable) return { path, state: 'na' as const }
        return { path, state: e.result.success ? 'pass' as const : 'miss' as const }
      }))
      return {
        model: row.model,
        groups: cells
      }
    }),
    totals: groups.map(group => group.paths.map(path => rows.filter(r => r.evals.some(e => e.evalPath === path && !e.result.success && !e.notAvailable)).length))
  }
})

// Squares are 20px with a 4px gap; a small group keeps room for its label
function groupWidth(count: number): string {
  return `${Math.max(count, 4) * 24 - 4}px`
}

const cellClass = {
  pass: 'bg-primary/70',
  miss: 'bg-error/70',
  na: 'bg-accented'
}

const cellLabel = {
  pass: 'passed',
  miss: 'missed all 4 attempts',
  na: 'not run'
}

// The matrix is one tab stop; arrow keys move between squares, and the focused or hovered
// square's eval and result show under it
const matrixGrid = useTemplateRef<HTMLElement>('matrixGrid')
const activeCell = ref({ row: 0, col: 0 })
type InspectedCell = { model: string, path: string, state: keyof typeof cellLabel }
// Pointer and keyboard are tracked apart, so the pointer leaving doesn't drop a focused square
const pointerCell = ref<InspectedCell | null>(null)
const focusedCell = ref<InspectedCell | null>(null)
const inspectedCell = computed(() => pointerCell.value ?? focusedCell.value)

function isActiveCell(row: number, col: number) {
  const rows = matrix.value.rows.length
  const cols = matrix.value.columns
  return row === Math.min(activeCell.value.row, rows - 1) && col === Math.min(activeCell.value.col, cols - 1)
}

function onKeydown(event: KeyboardEvent) {
  const moves: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }
  const { row, col } = activeCell.value
  let next: { row: number, col: number } | undefined
  if (moves[event.key]) {
    const [dRow, dCol] = moves[event.key]!
    next = { row: row + dRow, col: col + dCol }
  } else if (event.key === 'Home') {
    next = { row, col: 0 }
  } else if (event.key === 'End') {
    next = { row, col: matrix.value.columns - 1 }
  }
  if (!next) return
  event.preventDefault()
  next.row = Math.max(0, Math.min(next.row, matrix.value.rows.length - 1))
  next.col = Math.max(0, Math.min(next.col, matrix.value.columns - 1))
  activeCell.value = next
  nextTick(() => matrixGrid.value?.querySelector<HTMLElement>(`[data-cell="${next.row}-${next.col}"]`)?.focus())
}

function onCellFocus(row: number, col: number, model: string, cell: { path: string, state: keyof typeof cellLabel }) {
  activeCell.value = { row, col }
  hoveredModel.value = model
  focusedCell.value = { model, ...cell }
  // Arrow keys win over a pointer resting on another square until the pointer moves again
  pointerCell.value = null
}

function onCellEnter(model: string, cell: { path: string, state: keyof typeof cellLabel }) {
  pointerCell.value = { model, ...cell }
  hoveredModel.value = model
}

function onCellBlur() {
  hoveredModel.value = null
  focusedCell.value = null
}

function onRowLeave() {
  pointerCell.value = null
  hoveredModel.value = focusedCell.value?.model ?? null
}

function rowClass(model: string) {
  if (!hoveredModel.value) return ''
  return hoveredModel.value === model ? '' : 'opacity-40'
}
</script>

<template>
  <div class="rounded-lg bg-elevated/50 ring ring-default p-6 overflow-x-auto">
    <div class="flex flex-col gap-1 w-max">
      <div class="flex items-end gap-4 pb-2" aria-hidden="true">
        <span class="w-36 shrink-0" />
        <span
          v-for="group in matrix.groups"
          :key="group.category"
          class="shrink-0 text-sm font-semibold text-highlighted border-b border-default pb-1.5 whitespace-nowrap"
          :style="{ width: groupWidth(group.paths.length) }"
        >{{ group.category }}</span>
      </div>

      <div
        ref="matrixGrid"
        role="grid"
        aria-label="Eval results by model"
        class="flex flex-col gap-1"
        @keydown="onKeydown"
      >
        <div
          v-for="(row, r) in matrix.rows"
          :key="row.model"
          role="row"
          class="flex items-center gap-4 transition-opacity"
          :class="rowClass(row.model)"
          @mouseenter="hoveredModel = row.model"
          @mouseleave="onRowLeave"
        >
          <span role="rowheader" class="w-36 shrink-0 text-sm truncate" :class="hoveredModel === row.model ? 'text-highlighted font-medium' : 'text-toned'">{{ row.model }}</span>
          <div
            v-for="(cells, i) in row.groups"
            :key="i"
            role="presentation"
            class="flex gap-1 shrink-0"
            :style="{ width: groupWidth(cells.length) }"
          >
            <span
              v-for="(cell, j) in cells"
              :key="cell.path"
              role="gridcell"
              :data-cell="`${r}-${matrix.offsets[i]! + j}`"
              :tabindex="isActiveCell(r, matrix.offsets[i]! + j) ? 0 : -1"
              :aria-label="`${row.model}, ${cell.path}: ${cellLabel[cell.state]}`"
              class="size-5 rounded-sm shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
              :class="cellClass[cell.state]"
              @mouseenter="onCellEnter(row.model, cell)"
              @focus="onCellFocus(r, matrix.offsets[i]! + j, row.model, cell)"
              @blur="onCellBlur"
            />
          </div>
        </div>
      </div>

      <div class="flex items-center gap-4 pt-2 mt-1 border-t border-default" aria-hidden="true">
        <span class="w-36 shrink-0 text-sm text-muted">Missed by</span>
        <div
          v-for="(counts, i) in matrix.totals"
          :key="i"
          class="flex gap-1 shrink-0"
          :style="{ width: groupWidth(counts.length) }"
        >
          <span
            v-for="(count, j) in counts"
            :key="j"
            class="w-5 shrink-0 text-center text-xs font-semibold text-highlighted"
          >{{ count || '' }}</span>
        </div>
      </div>
    </div>

    <p class="h-5 mt-4 text-sm text-toned truncate" aria-hidden="true">
      <template v-if="inspectedCell">
        <span class="font-medium text-highlighted">{{ inspectedCell.model }}</span> · <span class="font-mono">{{ inspectedCell.path }}</span> · {{ cellLabel[inspectedCell.state] }}
      </template>
    </p>

    <div class="flex flex-wrap gap-5 mt-3 text-sm text-muted">
      <span class="inline-flex items-center gap-2"><span class="size-3 rounded-xs bg-primary/70" />Passed</span>
      <span class="inline-flex items-center gap-2"><span class="size-3 rounded-xs bg-error/70" />Missed all 4 attempts</span>
      <span class="inline-flex items-center gap-2"><span class="size-3 rounded-xs bg-elevated" />Not run</span>
    </div>
  </div>
</template>
