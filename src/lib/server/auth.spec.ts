import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/server', () => ({ getRequestEvent: () => ({}) }));
vi.mock('./db', () => ({ db: {} }));

const { safeNext } = await import('./auth');

describe('safeNext', () => {
	it('keeps paths of this app', () => {
		expect(safeNext('/domains/example.com?tab=dns')).toBe('/domains/example.com?tab=dns');
	});

	it.each([null, undefined, '', 'https://evil.test', '//evil.test', '/\\evil.test', 'domains'])(
		'falls back to / for %s',
		(to) => {
			expect(safeNext(to)).toBe('/');
		}
	);
});
