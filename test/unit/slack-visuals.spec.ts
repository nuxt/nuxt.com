import { describe, expect, it } from 'vitest'
import { visualBlocks } from '../../layers/nuxi/agent/lib/slack/reply'
import { chartInput, tableInput } from '../../layers/nuxi/agent/lib/slack/visuals'

const weekly = {
  type: 'line',
  title: 'Docs page views per week',
  labels: ['W1', 'W2', 'W3', 'W4'],
  series: [{ name: 'Views', values: [1200, 1350, 990, 1500] }],
  yLabel: 'Views'
}

describe('chartInput', () => {
  it('turns a line chart into a data_visualization block with one point per label', () => {
    expect(visualBlocks([weekly], [])).toEqual([{
      type: 'data_visualization',
      title: 'Docs page views per week',
      chart: {
        type: 'line',
        series: [{ name: 'Views', data: [{ label: 'W1', value: 1200 }, { label: 'W2', value: 1350 }, { label: 'W3', value: 990 }, { label: 'W4', value: 1500 }] }],
        axis_config: { categories: ['W1', 'W2', 'W3', 'W4'], y_label: 'Views' }
      }
    }])
  })

  it('turns a pie into segments', () => {
    expect(visualBlocks([{ type: 'pie', title: 'Deploy targets', labels: ['Vercel', 'Netlify'], series: [{ name: 'Sites', values: [3, 1] }] }], []))
      .toEqual([{ type: 'data_visualization', title: 'Deploy targets', chart: { type: 'pie', segments: [{ label: 'Vercel', value: 3 }, { label: 'Netlify', value: 1 }] } }])
  })

  it.each([
    ['a series missing a value', { ...weekly, series: [{ name: 'Views', values: [1, 2, 3] }] }],
    ['a label over 20 characters', { ...weekly, labels: ['W1', 'W2', 'W3', 'The fourth week of May'] }],
    ['a duplicate label', { ...weekly, labels: ['W1', 'W1', 'W3', 'W4'] }],
    ['a pie with two series', { type: 'pie', title: 'x', labels: ['a', 'b'], series: [{ name: 'A', values: [1, 2] }, { name: 'B', values: [1, 2] }] }],
    ['a pie slice of 0', { type: 'pie', title: 'x', labels: ['a', 'b'], series: [{ name: 'A', values: [0, 2] }] }]
  ])('refuses %s, which Slack would reject', (_, input) => {
    expect(chartInput.safeParse(input).success).toBe(false)
  })
})

describe('tableInput', () => {
  it('turns rows into a data_table with a header row and numbers that sort numerically', () => {
    expect(visualBlocks([], [{ caption: 'Module downloads', columns: ['Module', 'Downloads'], rows: [['pinia', 1234567.5], ['i18n', 2000], ['', 3]] }]))
      .toEqual([{
        type: 'data_table',
        caption: 'Module downloads',
        page_size: 3,
        rows: [
          [{ type: 'raw_text', text: 'Module' }, { type: 'raw_text', text: 'Downloads' }],
          [{ type: 'raw_text', text: 'pinia' }, { type: 'raw_number', value: 1234567.5, text: '1,234,567.5' }],
          [{ type: 'raw_text', text: 'i18n' }, { type: 'raw_number', value: 2000, text: '2,000' }],
          [{ type: 'raw_text', text: '—' }, { type: 'raw_number', value: 3, text: '3' }]
        ]
      }])
  })

  it('keeps small numbers readable and rounds large ones to two decimals', () => {
    const [table] = visualBlocks([], [{ caption: 'Rates', columns: ['Rate'], rows: [[0.004], [0.00123], [1234.567]] }]) as [{ rows: { text: string }[][] }]
    expect(table.rows.slice(1).map(([value]) => value!.text)).toEqual(['0.004', '0.00123', '1,234.57'])
  })

  it('refuses a row with the wrong number of cells', () => {
    expect(tableInput.safeParse({ caption: 'x', columns: ['a', 'b'], rows: [['1']] }).success).toBe(false)
  })

  it('counts the dash a blank cell becomes against Slack\'s 20,000 characters', () => {
    // The second table has 20,000 characters as typed, and 20,001 once its blank cell becomes '—'.
    expect(tableInput.safeParse({ caption: 'x', columns: ['a'], rows: [['x'.repeat(19998)], ['']] }).success).toBe(true)
    expect(tableInput.safeParse({ caption: 'x', columns: ['a'], rows: [['x'.repeat(19999)], ['']] }).success).toBe(false)
  })
})

describe('visualBlocks', () => {
  it('keeps the first two valid charts and the first table, skipping invalid calls', () => {
    const table = { caption: 't', columns: ['a'], rows: [['1']] }
    const blocks = visualBlocks(
      [{ ...weekly, title: 'bad', labels: ['only one'] }, { ...weekly, title: 'first' }, { ...weekly, title: 'second' }, { ...weekly, title: 'third' }],
      [{ ...table, caption: 'one' }, { ...table, caption: 'two' }]
    )
    expect(blocks.map(block => 'title' in block ? block.title : block.caption)).toEqual(['first', 'second', 'one'])
  })
})
