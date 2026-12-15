import { createHash, randomBytes } from 'node:crypto';
import { error, redirect } from '@sveltejs/kit';
import { and, eq, lt, ne } from 'drizzle-orm';
import { getRequestEvent } from '$app/server';
import { db } from './db';
import { account, session, type Account } from './db/schema';

export const SESSION_COOKIE = 'session';
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
/** security changes (adding a passkey, changing the email) need a sign-in or confirmation this recent */
const VERIFIED_MS = 10 * 60_000;

export type SessionUser = Pick<Account, 'id' | 'email' | 'name' | 'role'>;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

/** Only paths of this app, so `?to=` can't send anyone elsewhere. */
export const safeNext = (to: string | null | undefined) =>
	to && to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\') ? to : '/';

/** `path`, carrying `next` along as `?to=` unless that is just the start page. */
export const withNext = (path: string, next: string) =>
	next === '/' ? path : `${path}?to=${encodeURIComponent(next)}`;

/** True when no other account has this address. */
export async function emailFree(address: string, exceptAccountId?: string) {
	const [taken] = await db
		.select({ id: account.id })
		.from(account)
		.where(
			exceptAccountId
				? and(eq(account.email, address), ne(account.id, exceptAccountId))
				: eq(account.email, address)
		);
	return !taken;
}

// --- sessions ---------------------------------------------------------------

function setCookie(token: string, expiresAt: Date) {
	getRequestEvent().cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		expires: expiresAt
	});
}

export const currentSessionId = () => {
	const token = getRequestEvent().cookies.get(SESSION_COOKIE);
	return token ? hashToken(token) : null;
};

/** Every login method (sign-in link, passkey) ends here once the user is identified. */
export async function startLogin(accountId: string) {
	const token = newToken();
	const expiresAt = new Date(Date.now() + SESSION_TTL);
	await db
		.insert(session)
		.values({ id: hashToken(token), accountId, expiresAt, verifiedAt: new Date() });
	setCookie(token, expiresAt);
}

export async function deleteExpiredSessions() {
	await db.delete(session).where(lt(session.expiresAt, new Date()));
}

/** Resolve the session cookie. Extends sessions that are past half their life. */
export async function validateSession(token: string | undefined): Promise<SessionUser | null> {
	if (!token) return null;
	const id = hashToken(token);
	const [row] = await db
		.select({
			expiresAt: session.expiresAt,
			user: { id: account.id, email: account.email, name: account.name, role: account.role }
		})
		.from(session)
		.innerJoin(account, eq(account.id, session.accountId))
		.where(eq(session.id, id));

	if (!row) return null;
	if (row.expiresAt.getTime() < Date.now()) {
		await db.delete(session).where(eq(session.id, id));
		return null;
	}
	// sliding expiration (the cookie too, or it still ends after the first ttl)
	if (row.expiresAt.getTime() - Date.now() < SESSION_TTL / 2) {
		const expiresAt = new Date(Date.now() + SESSION_TTL);
		await db.update(session).set({ expiresAt }).where(eq(session.id, id));
		setCookie(token, expiresAt);
	}
	return row.user;
}

export async function destroySession() {
	const id = currentSessionId();
	if (id) await db.delete(session).where(eq(session.id, id));
	getRequestEvent().cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Logs the user out on every device, except the session `keepId`. */
export async function endSessions(accountId: string, keepId = '') {
	await db.delete(session).where(and(eq(session.accountId, accountId), ne(session.id, keepId)));
}

/** True when the user signed in or confirmed it's them within the last few minutes. */
export async function isRecentlyVerified() {
	const id = currentSessionId();
	if (!id) return false;
	const [row] = await db
		.select({ verifiedAt: session.verifiedAt })
		.from(session)
		.where(eq(session.id, id));
	return !!row?.verifiedAt && Date.now() - row.verifiedAt.getTime() < VERIFIED_MS;
}

/** For security changes: 403 `confirm-required` until the user confirms it's them. */
export async function requireRecentlyVerified() {
	if (!(await isRecentlyVerified())) error(403, 'confirm-required');
}

/** After "confirm it's you" (passkey or emailed code). */
export async function markVerified() {
	const id = currentSessionId();
	if (id) await db.update(session).set({ verifiedAt: new Date() }).where(eq(session.id, id));
}

/** For queries/forms: redirect to /login when not logged in. */
export function requireUser(): SessionUser {
	const { locals } = getRequestEvent();
	if (!locals.user) redirect(303, '/login');
	return locals.user;
}

/** For commands and live queries (which cannot redirect). */
export function requireUserOr401(): SessionUser {
	const { locals } = getRequestEvent();
	if (!locals.user) error(401, 'Not logged in');
	return locals.user;
}

/** For admin-only remote functions. Uses 403 so it also works in commands. */
export function requireAdmin(): SessionUser {
	const me = requireUserOr401();
	if (me.role !== 'admin') error(403, 'Only admins can do this');
	return me;
}
