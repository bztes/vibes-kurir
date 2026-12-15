<script lang="ts">
	import { getSmtp, saveSmtp, verifySmtp } from '#lib/remote/smtp.remote.js';
	import { errorMessage } from '#lib/errors.js';
	import {
		Alert,
		Button,
		Card,
		Checkbox,
		Field,
		FormActions,
		Input
	} from '#lib/components/ui/index.js';

	const saved = $derived(await getSmtp());

	/** the form, reset to the saved settings whenever they change */
	let smtp = $derived(
		saved
			? { ...saved, username: saved.username ?? '' }
			: { host: 'postfix', port: 587, secure: false, username: '', password: '', from: '' }
	);

	let busy = $state<'save' | 'verify' | 'remove' | null>(null);
	let status = $state<{ tone: 'success' | 'error'; text: string } | null>(null);

	const actions = {
		verify: async () => {
			await verifySmtp($state.snapshot(smtp));
			return 'Connected and signed in.';
		},
		save: async () => {
			await saveSmtp($state.snapshot(smtp));
			return 'Saved. Sign-in links are now sent by email.';
		},
		remove: async () => {
			await saveSmtp(null);
			return 'Removed. Sign-in links go to the log again.';
		}
	};

	async function run(kind: keyof typeof actions) {
		busy = kind;
		status = null;
		try {
			status = { tone: 'success', text: await actions[kind]() };
		} catch (e) {
			status = { tone: 'error', text: errorMessage(e) };
		} finally {
			busy = null;
		}
	}

	function submit(e: SubmitEvent) {
		e.preventDefault();
		void run('save');
	}
</script>

<Card
	title="Email"
	description="Mail server for sign-in links and confirmation codes. Without one, they go to the app's log."
>
	<form class="grid gap-4" onsubmit={submit}>
		<p class="text-sm text-fg-muted">
			To send through this server, create a mailbox such as noreply@your-domain and use host
			<code>postfix</code>, port 587 and its address and password.
		</p>
		<div class="grid grid-cols-[1fr_6rem] gap-3">
			<Field label="SMTP host">
				<Input bind:value={smtp.host} placeholder="postfix" required />
			</Field>
			<Field label="Port">
				<Input bind:value={smtp.port} type="number" min={1} max={65535} required />
			</Field>
		</div>
		<Field label="Username">
			<Input bind:value={smtp.username} autocomplete="off" placeholder="noreply@example.com" />
		</Field>
		<Field label="Password">
			<Input bind:value={smtp.password} type="password" autocomplete="new-password" />
		</Field>
		<Field label="Sender" hint="Must be an address the login may send as.">
			<Input bind:value={smtp.from} placeholder="Kurir <noreply@example.com>" required />
		</Field>
		<Checkbox
			checked={smtp.secure}
			onchange={(e: Event & { currentTarget: HTMLInputElement }) =>
				(smtp.secure = e.currentTarget.checked)}
			label="TLS from the start"
			description="For port 465. Otherwise STARTTLS is used when the server offers it."
		/>
		{#if status}<Alert tone={status.tone}>{status.text}</Alert>{/if}
		<FormActions>
			{#if saved}
				<Button type="button" variant="ghost" disabled={!!busy} onclick={() => run('remove')}>
					Remove
				</Button>
			{/if}
			<Button type="button" variant="secondary" disabled={!!busy} onclick={() => run('verify')}>
				Test connection
			</Button>
			<Button type="submit" disabled={!!busy}>Save</Button>
		</FormActions>
	</form>
</Card>
