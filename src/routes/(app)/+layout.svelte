<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import logo from '#lib/assets/logo.svg';
	import logoDark from '#lib/assets/logo-dark.svg';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import UserIcon from '@lucide/svelte/icons/user';
	import { getMe, logout } from '#lib/remote/auth.remote.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const me = $derived(await getMe());

	const nav = $derived([
		{
			href: resolve('/(app)'),
			label: 'Domains',
			active: page.url.pathname === '/' || page.url.pathname.startsWith('/domains')
		},
		...(me.role === 'admin'
			? [
					{
						href: resolve('/(app)/accounts'),
						label: 'Accounts',
						active: page.url.pathname.startsWith('/accounts')
					},
					{
						href: resolve('/(app)/settings'),
						label: 'Settings',
						active: page.url.pathname.startsWith('/settings')
					}
				]
			: [])
	]);

	const onAccount = $derived(
		page.url.pathname.startsWith('/account/') || page.url.pathname === '/account'
	);
</script>

<div class="min-h-dvh">
	<header class="border-b border-line bg-surface">
		<div class="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4 sm:px-6">
			<a href={resolve('/(app)')} class="shrink-0">
				<picture>
					<source srcset={logoDark} media="(prefers-color-scheme: dark)" />
					<img src={logo} alt="Kurir" class="h-9" />
				</picture>
			</a>
			<nav class="flex gap-1">
				{#each nav as item (item.href)}
					<a
						href={item.href}
						class={[
							'rounded-md px-2.5 py-1.5 text-sm font-medium',
							item.active ? 'bg-fill text-fg' : 'text-fg-muted hover:text-fg'
						]}
						aria-current={item.active ? 'page' : undefined}
					>
						{item.label}
					</a>
				{/each}
			</nav>
			<div class="ml-auto flex items-center gap-3">
				<a
					href={resolve('/(app)/account')}
					class={[
						'flex h-8 items-center gap-2 rounded-md px-2 text-sm',
						onAccount ? 'bg-fill text-fg' : 'text-fg-muted hover:bg-fill hover:text-fg'
					]}
					aria-current={onAccount ? 'page' : undefined}
					title="Your account"
				>
					<UserIcon class="size-4" />
					<span class="hidden sm:inline">{me.email}</span>
				</a>
				<form {...logout}>
					<button
						class="grid size-8 place-items-center rounded-md text-fg-muted hover:bg-fill hover:text-fg"
						aria-label="Sign out"
						title="Sign out"
					>
						<LogOutIcon class="size-4" />
					</button>
				</form>
			</div>
		</div>
	</header>

	<main class="mx-auto max-w-5xl px-4 py-8 sm:px-6">
		{@render children()}
	</main>
</div>
