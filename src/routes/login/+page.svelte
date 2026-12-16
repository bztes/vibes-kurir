<script lang="ts">
	import FingerprintIcon from '@lucide/svelte/icons/fingerprint';
	import MailIcon from '@lucide/svelte/icons/mail';
	import MailCheckIcon from '@lucide/svelte/icons/mail-check';
	import { page } from '$app/state';
	import { LinkRequest, PasskeyLogin } from '@bztes/vibes-pwdless/client';
	import {
		finishPasskeyLogin,
		needsSetup,
		requestLoginLink,
		setup,
		startPasskeyLogin
	} from '#lib/remote/auth.remote.js';
	import { Alert, Button, Field, Input } from '#lib/components/ui/index.js';

	const signUp = $derived(await needsSetup());
	const form = $derived(signUp ? setup : requestLoginLink);
	const to = $derived(page.url.searchParams.get('to') ?? '');
	/** how the last link went out; shows the "check your inbox" note */
	const link = new LinkRequest(requestLoginLink);
	const passkey = new PasskeyLogin(
		{ startPasskeyLogin, finishPasskeyLogin },
		{
			to: () => to,
			messages: {
				unknownPasskey: 'This passkey was removed from your account. Use a sign-in link.'
			}
		}
	);

	// offers passkeys in the email field's suggestions (sign-in only)
	$effect(() => {
		if (signUp || link.sent) return;
		return passkey.autofill();
	});
</script>

<svelte:head><title>{signUp ? 'Set up' : 'Sign in'} · Kurir</title></svelte:head>

{#if link.sent}
	<div
		class="grid justify-items-center gap-3 rounded-xl border border-line bg-surface p-6 text-center shadow-xs"
	>
		<MailCheckIcon class="size-8 text-success-fg" />
		<h1 class="text-lg font-semibold">Check your inbox</h1>
		<p class="text-sm text-fg-muted">
			{#if link.sent === 'email'}
				If the account exists, a sign-in link is on its way. It works once and expires in 15
				minutes.
			{:else}
				Kurir can't send email (no mail server under Settings → Email). If the account exists, the
				sign-in link is in the app's log: <code class="text-xs">docker compose logs app</code>.
			{/if}
		</p>
		<Button variant="ghost" size="sm" onclick={link.reset}>Back</Button>
	</div>
{:else}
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
		{#if signUp}
			<Field label="Name" issues={setup.fields.name.issues()}>
				<Input {...setup.fields.name.as('text')} autocomplete="name" />
			</Field>
			<Field
				label="Email"
				issues={setup.fields.email.issues()}
				hint="Sign-in links go here. Add a passkey next to sign in without one."
			>
				<Input {...setup.fields.email.as('email')} autocomplete="email" required />
			</Field>
		{:else}
			<input {...requestLoginLink.fields.to.as('hidden', to)} />
			<Field label="Email" issues={requestLoginLink.fields.username.issues()}>
				<Input
					{...requestLoginLink.fields.username.as('email')}
					autocomplete="username webauthn"
					required
				/>
			</Field>
		{/if}
		<Button type="submit" class="mt-1 w-full" disabled={!!form.pending}>
			{#if signUp}
				Create admin account
			{:else}
				<MailIcon /> Email me a sign-in link
			{/if}
		</Button>
	</form>

	{#if !signUp && passkey.supported}
		<div class="mt-4 grid gap-3">
			{#if passkey.error}<Alert tone="error">{passkey.error}</Alert>{/if}
			<Button variant="secondary" class="w-full" disabled={passkey.pending} onclick={passkey.login}>
				<FingerprintIcon /> Sign in with a passkey
			</Button>
		</div>
	{/if}
{/if}
