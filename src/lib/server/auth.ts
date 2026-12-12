import { createHash, randomBytes } from 'node:crypto';
import { error, invalid, redirect } from '@sveltejs/kit';
import { and, eq, lt, ne, sql } from 'drizzle-orm';
import { getRequestEvent } from '$app/server';
import { db } from './db';
import { account, session, type Account } from './db/schema';
import { hashPassword, verifyPassword } from './password';
import { Throttle, penalty } from './throttle';
import { hasTotp } from './totp';

export const SESSION_COOKIE = 'session';
const DAY = 24 * 60 * 60 * 1000;

export type SessionUser = Pick<Account, 'id' | 'email' | 'name' | 'role'>;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Only paths of this app, so `?to=` can't send anyone elsewhere. */
export const safeNext = (to: string | null | undefined) =>
	to && to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\') ? to : '/';

/** `path`, carrying `next` along as `?to=` unless that is just the start page. */
export const withNext = (path: string, next: string) =>
	next === '/' ? path : `${path}?to=${encodeURIComponent(next)}`;

/** Re-authentication, e.g. before turning off two-factor auth. */
export async function checkUserPassword(accountId: string, password: string) {
	const [found] = await db
		.select({ passwordHash: account.passwordHash })
		.from(account)
		.where(eq(account.id, accountId));
	return !!found && (await verifyPassword(found.passwordHash, password));
}

// --- password guessing ------------------------------------------------------

/** 5 wrong passwords in a row block a login name for 5 minutes. */
const passwordThrottle = new Throttle(5, 5 * 60_000);
// compared against when the user does not exist, so both cases take the same time
let dummyHash: Promise<string> | undefined;

/**
 * The user for these credentials, or null. Blocks a login name after too many
 * wrong passwords. Use inside forms.
 */
export async function checkLogin(email: string, password: string) {
	const wait = Math.ceil(passwordThrottle.blockedMs(email) / 60_000);
	if (wait > 0) invalid(`Too many wrong passwords. Try again in ${wait} min.`);

	const [found] = await db.select().from(account).where(eq(account.email, email));
	dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
	const ok = await verifyPassword(found?.passwordHash ?? (await dummyHash), password);
	if (found && ok) {
		passwordThrottle.succeed(email);
		return found;
	}
	await passwordThrottle.fail(email);
	return null;
}

// --- sessions ---------------------------------------------------------------

/**
 * A login runs through stages; only `full` sessions are logged in. Every other
 * stage is limited to its own page and expires quickly.
 */
const STAGES = {
	full: { ttl: 30 * DAY, route: null },
	/** password ok, second factor missing */
	mfa: { ttl: 5 * 60 * 1000, route: '/login/verify' }
} as const;
type SessionStage = keyof typeof STAGES;

export const stageRoute = (stage: SessionStage | undefined) => (stage ? STAGES[stage].route : null);
export const STAGE_PATHS: string[] = Object.values(STAGES).flatMap((s) => s.route ?? []);

/** wrong second-factor codes before the password has to be entered again */
const MFA_MAX_ATTEMPTS = 5;

function setCookie(token: string, stage: SessionStage, expiresAt: Date) {
	getRequestEvent().cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		// pending logins only live as long as the browser session
		expires: stage === 'full' ? expiresAt : undefined
	});
}

const currentSessionId = () => {
	const token = getRequestEvent().cookies.get(SESSION_COOKIE);
	return token ? sha256(token) : null;
};

async function createSession(accountId: string, stage: SessionStage) {
	const token = randomBytes(32).toString('base64url');
	const expiresAt = new Date(Date.now() + STAGES[stage].ttl);
	await db.insert(session).values({ id: sha256(token), accountId, expiresAt, stage });
	setCookie(token, stage, expiresAt);
}

/**
 * Every login method ends here once the user is identified: either a full
 * session, or a pending one when a second factor is still needed. A passkey
 * already proves both factors (`strong`). Returns where to go next.
 */
export async function startLogin(accountId: string, next = '/', strong = false) {
	const stage: SessionStage = !strong && (await hasTotp(accountId)) ? 'mfa' : 'full';
	await createSession(accountId, stage);
	const route = STAGES[stage].route;
	return route ? withNext(route, next) : next;
}

/** Removes sessions nobody can use anymore. */
export async function deleteExpiredSessions() {
	await db.delete(session).where(lt(session.expiresAt, new Date()));
}

/** Turns the pending session into a full one (with a new token). */
export async function upgradeSession() {
	const oldId = currentSessionId();
	if (!oldId) return;
	const token = randomBytes(32).toString('base64url');
	const expiresAt = new Date(Date.now() + STAGES.full.ttl);
	await db
		.update(session)
		.set({ id: sha256(token), stage: 'full', expiresAt, mfaFailures: 0 })
		.where(eq(session.id, oldId));
	setCookie(token, 'full', expiresAt);
}

/** Counts a wrong second-factor code. Ends the pending login once the limit is reached. */
export async function recordMfaFailure() {
	await penalty();
	const id = currentSessionId();
	if (!id) return false;
	const [row] = await db
		.update(session)
		.set({ mfaFailures: sql`${session.mfaFailures} + 1` })
		.where(eq(session.id, id))
		.returning({ n: session.mfaFailures });
	if (row && row.n < MFA_MAX_ATTEMPTS) return true;
	await destroySession();
	return false;
}

/** Resolve the session cookie. Extends full sessions that are past half their life. */
export async function validateSession(
	token: string | undefined
): Promise<{ user: SessionUser; stage: SessionStage } | null> {
	if (!token) return null;
	const id = sha256(token);
	const [row] = await db
		.select({
			expiresAt: session.expiresAt,
			stage: session.stage,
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
	if (row.stage === 'full' && row.expiresAt.getTime() - Date.now() < STAGES.full.ttl / 2) {
		const expiresAt = new Date(Date.now() + STAGES.full.ttl);
		await db.update(session).set({ expiresAt }).where(eq(session.id, id));
		setCookie(token, 'full', expiresAt);
	}
	return { user: row.user, stage: row.stage };
}

export async function destroySession() {
	const id = currentSessionId();
	if (id) await db.delete(session).where(eq(session.id, id));
	getRequestEvent().cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Logs the user out on every device except this one (after a password change …). */
export async function endOtherSessions(accountId: string) {
	await db
		.delete(session)
		.where(and(eq(session.accountId, accountId), ne(session.id, currentSessionId() ?? '')));
}

/** The user of a pending login in the given stage; otherwise back to the login page. */
export function requireStage(stage: Exclude<SessionStage, 'full'>): SessionUser {
	const current = getRequestEvent().locals.session;
	if (current?.stage !== stage) redirect(303, '/login');
	return current.user;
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
