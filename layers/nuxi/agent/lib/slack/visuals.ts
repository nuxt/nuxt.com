import { z } from 'zod'

// Slack draws these natively: `data_visualization` (charts) and `data_table` (sortable tables).
// The tools take a shape the model writes easily, check Slack's limits up front so a bad call fails
// while the model can still fix it, and the reply renderer turns each call into its block.

/** Slack shows at most two charts in one message; a reply also gets one table, to stay readable. */
export const MAX_CHARTS = 2
export const MAX_TABLES = 1
const TABLE_CHARACTERS = 20_000

const label = z.string().trim().min(1).max(20)

export const chartInput = z.object({
  type: z.enum(['line', 'bar', 'area', 'pie'])
    .describe('`line` for a trend over time, `bar` to compare categories, `area` for a total over time and its parts, `pie` for shares of one whole.'),
  title: z.string().trim().min(1).max(50).describe('Shown above the chart, with the unit, such as `Docs page views per week`.'),
  labels: z.array(label).min(1).max(20)
    .describe('The x-axis categories in order, such as weeks or module names, or the slices of a pie. 20 characters each at most.'),
  series: z.array(z.object({
    name: label.describe('Shown in the legend.'),
    values: z.array(z.number()).describe('One value per label, in the same order.')
  })).min(1).max(12).describe('One series per line or bar group. A pie has exactly one.'),
  xLabel: z.string().trim().min(1).max(50).optional(),
  yLabel: z.string().trim().min(1).max(50).optional().describe('The unit, such as `Views` or `USD`.')
}).superRefine((chart, ctx) => {
  if (new Set(chart.labels).size !== chart.labels.length) ctx.addIssue({ code: 'custom', path: ['labels'], message: 'Labels must be unique.' })
  if (new Set(chart.series.map(series => series.name)).size !== chart.series.length) {
    ctx.addIssue({ code: 'custom', path: ['series'], message: 'Series names must be unique.' })
  }
  chart.series.forEach((series, index) => {
    if (series.values.length !== chart.labels.length) {
      ctx.addIssue({ code: 'custom', path: ['series', index, 'values'], message: `Give exactly one value per label: ${chart.labels.length}, not ${series.values.length}.` })
    }
  })
  if (chart.type !== 'pie') return
  if (chart.series.length !== 1) ctx.addIssue({ code: 'custom', path: ['series'], message: 'A pie chart has exactly one series.' })
  if (chart.labels.length > 12) ctx.addIssue({ code: 'custom', path: ['labels'], message: 'A pie chart has 12 slices at most; group the rest into "Other".' })
  if (chart.series.some(series => series.values.some(value => value <= 0))) {
    ctx.addIssue({ code: 'custom', path: ['series'], message: 'Pie slices must be greater than 0.' })
  }
})

export const tableInput = z.object({
  caption: z.string().trim().min(1).max(200).describe('What the table lists, such as `Showcase sites that left Nuxt`.'),
  columns: z.array(z.string().trim().min(1).max(100)).min(1).max(20),
  rows: z.array(z.array(z.union([z.string(), z.number()]))).min(1).max(200)
    .describe('One array per row, one cell per column. Give numbers as numbers, so the column sorts numerically.')
}).superRefine((table, ctx) => {
  table.rows.forEach((row, index) => {
    if (row.length !== table.columns.length) {
      ctx.addIssue({ code: 'custom', path: ['rows', index], message: `Row ${index + 1} has ${row.length} cells; give one per column (${table.columns.length}).` })
    }
  })
  // Count what Slack receives: blanks become a dash and numbers are formatted.
  const characters = [...table.columns, ...table.rows.flat()].reduce<number>((total, value) => total + cell(value).text.length, 0)
  if (characters > TABLE_CHARACTERS) {
    ctx.addIssue({ code: 'custom', path: ['rows'], message: `Slack takes ${TABLE_CHARACTERS} characters per table; this one has ${characters}. Show fewer rows or shorter cells.` })
  }
})

export type ChartInput = z.infer<typeof chartInput>
export type TableInput = z.infer<typeof tableInput>

// Two decimals, or three significant digits when that shows more, so 0.004 doesn't read as 0.
const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, maximumSignificantDigits: 3, roundingPriority: 'morePrecision' })

export function chartBlock(chart: ChartInput) {
  if (chart.type === 'pie') {
    return {
      type: 'data_visualization',
      title: chart.title,
      chart: { type: 'pie', segments: chart.labels.map((label, index) => ({ label, value: chart.series[0]!.values[index]! })) }
    }
  }
  return {
    type: 'data_visualization',
    title: chart.title,
    chart: {
      type: chart.type,
      series: chart.series.map(series => ({
        name: series.name,
        data: chart.labels.map((label, index) => ({ label, value: series.values[index]! }))
      })),
      axis_config: {
        categories: chart.labels,
        ...(chart.xLabel && { x_label: chart.xLabel }),
        ...(chart.yLabel && { y_label: chart.yLabel })
      }
    }
  }
}

function cell(value: string | number) {
  if (typeof value === 'number') return { type: 'raw_number', value, text: numbers.format(value) }
  return { type: 'raw_text', text: value.trim() || '—' }
}

export function tableBlock(table: TableInput) {
  return {
    type: 'data_table',
    caption: table.caption,
    page_size: Math.min(table.rows.length, 10),
    rows: [table.columns.map(cell), ...table.rows.map(row => row.map(cell))]
  }
}
