<script lang="ts">
	import icon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<main class="grid min-h-dvh place-items-center px-4">
	<div class="w-full max-w-sm">
		<img src={icon} alt="" class="mx-auto mb-4 size-10" />
		{@render children()}
	</div>
</main>
