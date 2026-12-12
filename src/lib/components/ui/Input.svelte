<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { input } from './variants';

	let {
		class: className,
		suffix,
		value = $bindable(),
		...rest
	}: Omit<HTMLInputAttributes, 'class' | 'value'> & {
		class?: string;
		suffix?: string;
		value?: string | number | null;
	} = $props();
</script>

{#if suffix}
	<div class="flex items-stretch">
		<input class={input({ class: ['rounded-r-none', className ?? ''] })} bind:value {...rest} />
		<span
			class="flex items-center rounded-r-lg border border-l-0 border-line-strong bg-subtle px-3 text-sm text-fg-muted"
		>
			{suffix}
		</span>
	</div>
{:else}
	<input class={input({ class: className })} bind:value {...rest} />
{/if}
