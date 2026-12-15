<script setup lang="ts">
	const emit = defineEmits<{ change: [value: number] }>()
	emit('change', 'not-a-number')
</script>

<template>
	<button @click="emit('change', 'not-a-number')">click</button>
</template>
