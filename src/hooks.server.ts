import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { runMigrations } from '#lib/server/db/index.js';
import {
	SESSION_COOKIE,
	deleteExpiredSessions,
	validateSession,
	withNext
} from '#lib/server/auth.js';
import { syncDkimKeys } from '#lib/server/dkim.js';
import { deleteExpiredLoginLinks } from '#lib/server/login-link.js';

export const init: ServerInit = async () => {
	if (building) return;

	await runMigrations();

	const sweep = () =>
		Promise.all([deleteExpiredSessions(), deleteExpiredLoginLinks()]).catch((e) =>
			console.error('Session cleanup failed:', e)
		);
	await sweep();
	setInterval(() => void sweep(), 60 * 60 * 1000).unref();

	try {
		const n = await syncDkimKeys();
		console.log(`Synced ${n} DKIM key(s) to redis`);
	} catch (e) {
		console.error('DKIM sync failed, outgoing mail will be unsigned:', e);
	}
};

/** Pages anyone may open, signed in or not (the button of a sign-in link). */
const PUBLIC = ['/login/link'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await validateSession(event.cookies.get(SESSION_COOKIE));

	// remote functions check the login themselves; this routes page loads
	const path = event.url.pathname;
	if (
		!event.isRemoteRequest &&
		!path.startsWith('/_app') &&
		path !== '/health' &&
		!PUBLIC.includes(path)
	) {
		if (event.locals.user) {
			if (path === '/login') redirect(303, '/');
		} else if (path !== '/login' && !event.isDataRequest && isPageLoad(event.request)) {
			// come back here after signing in
			redirect(303, withNext('/login', path + event.url.search));
		}
	}
	return resolve(event);
};

const isPageLoad = (request: Request) =>
	request.method === 'GET' && !!request.headers.get('accept')?.includes('text/html');

export const handleError: HandleServerError = ({ kind, error }) => {
	if (kind === 'unknown') console.error(error);
	if (kind === 'validation') return { message: 'Invalid request' };
};
