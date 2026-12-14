<script setup lang="ts">
// Interaction results from the e18e framework benchmark (Nuxt 4.7, November 2026).
const stats = [
  { label: 'Interaction latency', server: '10.05', client: '10.29' },
  { label: 'Work to commit', server: '2.86', client: '3.19' }
]
</script>

<template>
  <table aria-label="Nuxt 4.7 interaction benchmark" class="w-full text-end text-xs text-muted sm:text-sm">
    <thead>
      <tr class="*:pb-2 *:font-normal">
        <th scope="col" class="text-start">
          Metric
        </th>
        <th scope="col">
          Server<span class="max-sm:sr-only">-rendered</span>
        </th>
        <th scope="col">
          Client<span class="max-sm:sr-only">-rendered</span>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="s in stats" :key="s.label" class="border-t border-(--hair) text-highlighted *:py-2">
        <th scope="row" class="text-start font-normal">
          {{ s.label }}
        </th>
        <td class="font-mono tabular-nums">
          {{ s.server }} ms
        </td>
        <td class="font-mono tabular-nums">
          {{ s.client }} ms
        </td>
      </tr>
    </tbody>
  </table>
</template>
