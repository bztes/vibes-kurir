<script lang="ts">
	import { onMount } from 'svelte';
	import {
		browserSupportsWebAuthn,
		browserSupportsWebAuthnAutofill,
		sendSignal,
		startAuthentication
	} from '@simplewebauthn/browser';
	import FingerprintIcon from '@lucide/svelte/icons/fingerprint';
	import { page } from '$app/state';
	import { login, needsSetup, setup } from '#lib/remote/auth.remote.js';
	import { finishPasskeyLogin, startPasskeyLogin } from '#lib/remote/passkey.remote.js';
	import { passkeyError } from '#lib/passkey.js';
	import { Alert, Button, Field, Input } from '#lib/components/ui/index.js';

	const signUp = $derived(await needsSetup());
	const form = $derived(signUp ? setup : login);
	const to = $derived(page.url.searchParams.get('to') ?? '');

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
		try {
			const optionsJSON = await startPasskeyLogin();
			const response = await startAuthentication({ optionsJSON, useBrowserAutofill: autofill });
			passkeyBusy = true;
			try {
				const { location } = await finishPasskeyLogin({ response, to: to || undefined });
				window.location.assign(location);
			} catch (e) {
				if (passkeyError(e) !== 'unknown-passkey') throw e;
				// removed here, but still saved on the device: let the device forget it
				void sendSignal({
					signalName: 'unknownCredential',
					rpID: window.location.hostname,
					credentialID: response.id
				}).catch(() => {});
				throw new Error('This passkey was removed from your account. Use your password.', {
					cause: e
				});
			}
		} catch (e) {
			// an autofill request is cancelled whenever the button starts another one
			const message = passkeyError(e);
			if (message) passkeyMessage = message;
			passkeyBusy = false;
		}
	}

	onMount(() => {
		passkeysSupported = browserSupportsWebAuthn();
	});

	// starts the browser's passkey suggestions in the email field (sign-in only)
	$effect(() => {
		if (signUp) return;
		void browserSupportsWebAuthnAutofill().then((ok) => {
			if (ok) void passkeyLogin(true);
		});
	});
</script>

<svelte:head><title>{signUp ? 'Set up' : 'Sign in'} · Kurir</title></svelte:head>

<div class="mb-8 text-center">
	<h1 class="text-xl font-semibold">{signUp ? 'Set up Kurir' : 'Sign in to Kurir'}</h1>
	{#if signUp}
		<p class="mt-2 text-sm text-fg-muted">Create the admin account. Sign-up closes after this.</p>
	{/if}
</div>

<form {...form} class="grid gap-4 rounded-xl border border-line bg-surface p-6 shadow-xs">
	{#each form.fields.allIssues()?.filter((i) => !i.path.length) ?? [] as issue (issue.message)}
		<Alert tone="error">{issue.message}</Alert>
	{/each}
	{#if !signUp}<input {...login.fields.to.as('hidden', to)} />{/if}
	{#if signUp}
		<Field label="Name" issues={setup.fields.name.issues()}>
			<Input {...setup.fields.name.as('text')} autocomplete="name" />
		</Field>
	{/if}
	<Field label="Email" issues={form.fields.email.issues()}>
		<Input
			{...form.fields.email.as('email')}
			autocomplete={signUp ? 'username' : 'username webauthn'}
			required
		/>
	</Field>
	<Field label="Password" issues={form.fields._password.issues()}>
		<Input
			{...form.fields._password.as('password')}
			autocomplete={signUp ? 'new-password' : 'current-password'}
			minlength={signUp ? 10 : undefined}
			required
		/>
	</Field>
	<Button type="submit" class="mt-1 w-full" disabled={!!form.pending}>
		{signUp ? 'Create admin account' : 'Sign in'}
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
