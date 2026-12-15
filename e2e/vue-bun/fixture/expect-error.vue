<script setup lang="ts">
	import StringPropComponent from './string-prop-component.vue'
	const ok: string = 'ok'
</script>

<template>
	<!-- @vue-expect-error -->
	<StringPropComponent :foo="123" />
	<!-- @vue-expect-error -->
	{{ notDefinedAnywhere }}
	<!-- @vue-expect-error -->
	<div>{{ ok }}</div>
</template>
