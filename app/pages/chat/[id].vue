<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: [
    function (to) {
      if (to.name !== 'chat-id') return navigateTo('/dashboard/chat', { redirectCode: 301 })
      return navigateTo(`/dashboard/chat/${to.params.id}`, { redirectCode: 301 })
    }
  ]
})
</script>

<template>
  <div />
</template>
