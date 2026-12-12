import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { runMigrations } from '#lib/server/db/index.js';
import {
	SESSION_COOKIE,
	STAGE_PATHS,
	deleteExpiredSessions,
	stageRoute,
	validateSession,
	withNext
} from '#lib/server/auth.js';
import { syncDkimKeys } from '#lib/server/dkim.js';

export const init: ServerInit = async () => {
	if (building) return;

	await runMigrations();

	const sweep = () =>
		deleteExpiredSessions().catch((e) => console.error('Session cleanup failed:', e));
	await sweep();
	setInterval(() => void sweep(), 60 * 60 * 1000).unref();

	try {
		const n = await syncDkimKeys();
		console.log(`Synced ${n} DKIM key(s) to redis`);
	} catch (e) {
		console.error('DKIM sync failed, outgoing mail will be unsigned:', e);
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	const current = await validateSession(event.cookies.get(SESSION_COOKIE));
	event.locals.session = current;
	event.locals.user = current?.stage === 'full' ? current.user : null;

	// remote functions check the login themselves; this routes page loads
	const path = event.url.pathname;
	if (!event.isRemoteRequest && !path.startsWith('/_app') && path !== '/health') {
		const pendingRoute = stageRoute(current?.stage);
		if (pendingRoute) {
			// unfinished login: only its own page
			if (path !== pendingRoute) redirect(303, pendingRoute);
		} else if (STAGE_PATHS.includes(path)) {
			redirect(303, event.locals.user ? '/' : '/login');
		} else if (
			!event.locals.user &&
			path !== '/login' &&
			!event.isDataRequest &&
			isPageLoad(event.request)
		) {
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
