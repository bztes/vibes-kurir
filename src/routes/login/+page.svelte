<script lang="ts">
	import { onMount } from 'svelte';
	import {
		browserSupportsWebAuthn,
		browserSupportsWebAuthnAutofill,
		sendSignal,
		startAuthentication
	} from '@simplewebauthn/browser';
	import FingerprintIcon from '@lucide/svelte/icons/fingerprint';
	import MailIcon from '@lucide/svelte/icons/mail';
	import MailCheckIcon from '@lucide/svelte/icons/mail-check';
	import { page } from '$app/state';
	import { needsSetup, requestLoginLink, setup } from '#lib/remote/auth.remote.js';
	import { finishPasskeyLogin, startPasskeyLogin } from '#lib/remote/passkey.remote.js';
	import { passkeyError } from '#lib/passkey.js';
	import { Alert, Button, Field, Input } from '#lib/components/ui/index.js';

	const signUp = $derived(await needsSetup());
	const form = $derived(signUp ? setup : requestLoginLink);
	const to = $derived(page.url.searchParams.get('to') ?? '');
	/** how the last link went out; shows the "check your inbox" note */
	let sent = $state<'email' | 'log' | null>(null);

	// --- passkeys ---
	let passkeysSupported = $state(false);
	let passkeyBusy = $state(false);
	let passkeyMessage = $state('');

	/**
	 * Signs in with a passkey. `autofill` waits quietly for one to be picked in the
	 * email field's suggestions; the button opens the browser's passkey dialog.
	 */
	async function passkeyLogin(autofill = false) {
		passkeyMessage = '';
		if (!autofill) passkeyBusy = true;
		let credentialID: string | undefined;
		try {
			const optionsJSON = await startPasskeyLogin();
			const response = await startAuthentication({ optionsJSON, useBrowserAutofill: autofill });
			credentialID = response.id;
			passkeyBusy = true;
			const { location } = await finishPasskeyLogin({ response, to: to || undefined });
			window.location.assign(location);
		} catch (e) {
			// an autofill request is cancelled whenever the button starts another one
			const message = passkeyError(e);
			if (message === 'unknown-passkey' && credentialID) {
				// removed here, but still saved on the device: let the device forget it
				void sendSignal({
					signalName: 'unknownCredential',
					rpID: window.location.hostname,
					credentialID
				}).catch(() => {});
				passkeyMessage = 'This passkey was removed from your account. Use a sign-in link.';
			} else if (message) passkeyMessage = message;
			passkeyBusy = false;
		}
	}

	onMount(() => {
		passkeysSupported = browserSupportsWebAuthn();
	});

	// starts the browser's passkey suggestions in the email field (sign-in only)
	$effect(() => {
		if (signUp || sent) return;
		void browserSupportsWebAuthnAutofill().then((ok) => {
			if (ok) void passkeyLogin(true);
		});
	});
</script>

<svelte:head><title>{signUp ? 'Set up' : 'Sign in'} · Kurir</title></svelte:head>

{#if sent}
	<div
		class="grid justify-items-center gap-3 rounded-xl border border-line bg-surface p-6 text-center shadow-xs"
	>
		<MailCheckIcon class="size-8 text-success-fg" />
		<h1 class="text-lg font-semibold">Check your inbox</h1>
		<p class="text-sm text-fg-muted">
			{#if sent === 'email'}
				If the account exists, a sign-in link is on its way. It works once and expires in 15
				minutes.
			{:else}
				Kurir can't send email (no mail server under Settings → Email). If the account exists, the
				sign-in link is in the app's log: <code class="text-xs">docker compose logs app</code>.
			{/if}
		</p>
		<Button variant="ghost" size="sm" onclick={() => (sent = null)}>Back</Button>
	</div>
{:else}
	<div class="mb-8 text-center">
		<h1 class="text-xl font-semibold">{signUp ? 'Set up Kurir' : 'Sign in to Kurir'}</h1>
		{#if signUp}
			<p class="mt-2 text-sm text-fg-muted">Create the admin account. Sign-up closes after this.</p>
		{/if}
	</div>

	<form
		{...form.enhance(async ({ submit }) => {
			if ((await submit()) && !signUp) sent = requestLoginLink.result?.via ?? null;
		})}
		class="grid gap-4 rounded-xl border border-line bg-surface p-6 shadow-xs"
	>
		{#each form.fields.allIssues()?.filter((i) => !i.path.length) ?? [] as issue (issue.message)}
			<Alert tone="error">{issue.message}</Alert>
		{/each}
		{#if signUp}
			<Field label="Name" issues={setup.fields.name.issues()}>
				<Input {...setup.fields.name.as('text')} autocomplete="name" />
			</Field>
		{:else}
			<input {...requestLoginLink.fields.to.as('hidden', to)} />
		{/if}
		<Field
			label="Email"
			issues={form.fields.email.issues()}
			hint={signUp
				? 'Sign-in links go here. Add a passkey next to sign in without one.'
				: undefined}
		>
			<Input
				{...form.fields.email.as('email')}
				autocomplete={signUp ? 'email' : 'username webauthn'}
				required
			/>
		</Field>
		<Button type="submit" class="mt-1 w-full" disabled={!!form.pending}>
			{#if signUp}
				Create admin account
			{:else}
				<MailIcon /> Email me a sign-in link
			{/if}
		</Button>
	</form>

	{#if !signUp && passkeysSupported}
		<div class="mt-4 grid gap-3">
			{#if passkeyMessage}<Alert tone="error">{passkeyMessage}</Alert>{/if}
			<Button
				variant="secondary"
				class="w-full"
				disabled={passkeyBusy}
				onclick={() => passkeyLogin()}
			>
				<FingerprintIcon /> Sign in with a passkey
			</Button>
		</div>
	{/if}
{/if}
