<script lang="ts">
	import MailIcon from '@lucide/svelte/icons/mail';
	import { setAccountEmailByAdmin } from '#lib/remote/accounts.remote.js';
	import { errorMessage } from '#lib/errors.js';
	import { Alert, Button, Dialog, Field, FormActions, Input } from '#lib/components/ui/index.js';

	let { account }: { account: { id: string; email: string } } = $props();

	let open = $state(false);
	let email = $state('');
	let busy = $state(false);
	let message = $state('');

	function show() {
		email = account.email;
		message = '';
		open = true;
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		message = '';
		try {
			await setAccountEmailByAdmin({ id: account.id, email });
			open = false;
		} catch (err) {
			message = errorMessage(err, 'Could not save');
		} finally {
			busy = false;
		}
	}
</script>

<Button
	variant="ghost"
	size="icon"
	onclick={show}
	title="Change email"
	aria-label="Change email of {account.email}"
>
	<MailIcon />
</Button>

<Dialog
	bind:open
	title="Email of {account.email}"
	description="They sign in with it. They are signed out on all devices."
>
	<form class="grid gap-4" onsubmit={save}>
		<Field label="Email">
			<Input type="email" bind:value={email} autocomplete="off" required />
		</Field>
		{#if message}<Alert tone="error">{message}</Alert>{/if}
		<FormActions>
			<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
			<Button type="submit" disabled={busy}>Save</Button>
		</FormActions>
	</form>
</Dialog>
