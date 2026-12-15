<script lang="ts">
	import SmtpCard from './SmtpCard.svelte';
</script>

<svelte:head><title>Settings · Kurir</title></svelte:head>

<div class="mb-6">
	<h1 class="text-2xl font-semibold tracking-tight">Settings</h1>
	<p class="mt-1 text-sm text-fg-muted">Apply to the whole app and everyone signing in.</p>
</div>

<div class="grid max-w-lg gap-6">
	<SmtpCard />
</div>
