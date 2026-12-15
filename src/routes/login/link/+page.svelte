<script lang="ts">
	import LogInIcon from '@lucide/svelte/icons/log-in';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { useLoginLink } from '#lib/remote/auth.remote.js';
	import { Alert, Button } from '#lib/components/ui/index.js';

	const token = $derived(page.url.searchParams.get('token') ?? '');
</script>

<svelte:head><title>Sign in · Kurir</title></svelte:head>

<!-- a button instead of signing in right away: mail scanners open links too -->
<div class="mb-8 text-center">
	<h1 class="text-xl font-semibold">Sign in to Kurir</h1>
	<p class="mt-2 text-sm text-fg-muted">Continue to sign in with your sign-in link.</p>
</div>

<form {...useLoginLink} class="grid gap-4 rounded-xl border border-line bg-surface p-6 shadow-xs">
	<input {...useLoginLink.fields.token.as('hidden', token)} />
	{#each useLoginLink.fields.allIssues() ?? [] as issue (issue.message)}
		<Alert tone="error">{issue.message}</Alert>
	{/each}
	<Button type="submit" class="w-full" disabled={!!useLoginLink.pending}>
		<LogInIcon /> Sign in
	</Button>
</form>

<p class="mt-4 text-center text-sm">
	<a href={resolve('/login')} class="text-fg-muted hover:text-fg">Ask for a new link</a>
</p>
