<script lang="ts">
	import { changeEmail, getMe } from '#lib/remote/auth.remote.js';
	import {
		Alert,
		Button,
		Card,
		Dialog,
		Field,
		FormActions,
		Input
	} from '#lib/components/ui/index.js';
	import ConfirmIdentity from './ConfirmIdentity.svelte';
	import PasskeysCard from './PasskeysCard.svelte';
	import SmtpCard from './SmtpCard.svelte';

	const me = $derived(await getMe());
	const { email } = changeEmail.fields;

	let emailForm = $state<HTMLFormElement>();
	/** changing the email needs a recent sign-in, like adding a passkey */
	let confirming = $state(false);
</script>

<svelte:head><title>Settings · Kurir</title></svelte:head>

<h1 class="mb-6 text-2xl font-semibold tracking-tight">Settings</h1>

<div class="grid max-w-lg gap-6">
	<Card title="Your email" description="You sign in with it; sign-in links go here.">
		<form
			bind:this={emailForm}
			{...changeEmail.enhance(async ({ submit }) => {
				if ((await submit()) && changeEmail.result?.confirm) confirming = true;
			})}
			class="grid gap-4"
		>
			{#if changeEmail.result?.saved}
				<Alert tone="success">Email saved. You were signed out on your other devices.</Alert>
			{/if}
			<Field label="Email" issues={email.issues()}>
				<Input {...email.as('email', me.email)} autocomplete="email" required />
			</Field>
			<FormActions>
				<Button type="submit" disabled={!!changeEmail.pending}>Save</Button>
			</FormActions>
		</form>
	</Card>
	<PasskeysCard />
	{#if me.role === 'admin'}<SmtpCard />{/if}
</div>

<Dialog bind:open={confirming} title="Confirm it's you">
	<ConfirmIdentity
		onconfirmed={() => {
			confirming = false;
			emailForm?.requestSubmit();
		}}
		oncancel={() => (confirming = false)}
	/>
</Dialog>
