import { tv, type VariantProps } from 'tailwind-variants';

export const button = tv({
	base: [
		'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors',
		'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500',
		'disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0'
	],
	variants: {
		variant: {
			primary: 'bg-inverted text-fg-inverted shadow-sm hover:bg-inverted-hover',
			secondary: 'border border-line bg-surface text-fg shadow-xs hover:bg-subtle',
			ghost: 'text-fg-muted hover:bg-fill hover:text-fg',
			danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-500'
		},
		size: {
			sm: 'h-8 px-2.5 text-sm',
			md: 'h-9 px-3.5 text-sm',
			icon: 'size-8'
		}
	},
	defaultVariants: { variant: 'primary', size: 'md' }
});
export type ButtonVariants = VariantProps<typeof button>;

export const input = tv({
	base: [
		'block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg shadow-xs',
		'placeholder:text-fg-faint focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 focus:outline-none',
		'aria-invalid:border-rose-400 aria-invalid:focus:ring-rose-500/15',
		'disabled:bg-subtle disabled:text-fg-muted'
	]
});

export const field = tv({
	slots: {
		root: 'grid gap-1.5',
		label: 'text-sm font-medium text-fg',
		hint: 'text-xs text-fg-muted',
		issue: 'text-xs font-medium text-danger'
	}
});

export const card = tv({
	slots: {
		root: 'overflow-hidden rounded-xl border border-line bg-surface shadow-xs',
		header:
			'flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle px-5 py-4',
		title: 'text-base font-semibold text-fg',
		description: 'mt-0.5 text-sm text-fg-muted',
		body: 'p-5'
	},
	variants: {
		flush: { true: { body: 'p-0' } }
	}
});

export const badge = tv({
	base: 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset [&_svg]:size-3',
	variants: {
		tone: {
			neutral: 'bg-subtle text-fg-muted ring-line',
			ok: 'bg-success-bg text-success-fg ring-emerald-600/20',
			warn: 'bg-warning-bg text-warning-fg ring-amber-600/25',
			bad: 'bg-danger-bg text-danger-fg ring-rose-600/20',
			info: 'bg-info-bg text-info-fg ring-indigo-600/20'
		}
	},
	defaultVariants: { tone: 'neutral' }
});
export type BadgeVariants = VariantProps<typeof badge>;

export const table = tv({
	slots: {
		wrap: 'overflow-x-auto',
		root: 'w-full text-left text-sm',
		th: 'px-5 py-2.5 text-xs font-medium tracking-wide text-fg-muted uppercase',
		tr: 'border-t border-line-subtle',
		td: 'px-5 py-3 align-middle text-fg-2'
	}
});

export const alert = tv({
	base: 'rounded-lg px-3.5 py-2.5 text-sm',
	variants: {
		tone: {
			error: 'bg-danger-bg text-danger-fg',
			success: 'bg-success-bg text-success-fg',
			info: 'bg-fill text-fg-2'
		}
	},
	defaultVariants: { tone: 'info' }
});
