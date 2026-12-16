import type { HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { runMigrations } from '#lib/server/db/index.js';
import { auth } from '#lib/server/auth.js';
import { syncDkimKeys } from '#lib/server/dkim.js';

export const init: ServerInit = async () => {
	if (building) return;

	await runMigrations();

	const sweep = () => auth.cleanup().catch((e) => console.error('Session cleanup failed:', e));
	await sweep();
	setInterval(() => void sweep(), 60 * 60 * 1000).unref();

	try {
		const n = await syncDkimKeys();
		console.log(`Synced ${n} DKIM key(s) to redis`);
	} catch (e) {
		console.error('DKIM sync failed, outgoing mail will be unsigned:', e);
	}
};

/** Sends signed-out page loads to /login; remote functions check the login themselves. */
export const handle = auth.handle({ public: ['/login/link', '/health'] });

export const handleError: HandleServerError = ({ kind, error }) => {
	if (kind === 'unknown') console.error(error);
	if (kind === 'validation') return { message: 'Invalid request' };
};
