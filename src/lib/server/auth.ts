/**
 * Passwordless sign-in (passkeys, sign-in links, "confirm it's you") via
 * @bztes/vibes-pwdless. Accounts are created by admins (and the first one at
 * setup), so there is no open sign-up.
 */
import { error } from '@sveltejs/kit';
import { and, eq, ne, type SQL } from 'drizzle-orm';
import { getRequestEvent } from '$app/server';
import { ORIGIN } from '$app/env/private';
import { createAuth, normalizeEmail } from '@bztes/vibes-pwdless/server';
import { drizzleStore } from '@bztes/vibes-pwdless/server/drizzle';
import { db } from './db';
import { account, credential, loginToken, session } from './db/schema';
import { delivery, mailEmailChanged, mailSecret } from './mail';

const sessionUser = {
	id: account.id,
	email: account.email,
	name: account.name,
	role: account.role
};

async function userWhere(where: SQL) {
	const [row] = await db.select(sessionUser).from(account).where(where);
	return row ?? null;
}

export const auth = createAuth({
	appName: 'Kurir',
	getRequestEvent,
	// never from the Host header, so sign-in links can't be pointed elsewhere;
	// `pnpm dev` without ORIGIN falls back to the request
	origin: () => ORIGIN ?? getRequestEvent().url.origin,
	store: drizzleStore(db, { session, loginToken, credential }),
	users: {
		byId: (id) => userWhere(eq(account.id, id)),
		find: (email) => userWhere(eq(account.email, email)),
		normalize: normalizeEmail,
		passkeyName: (u) => ({ name: u.email, displayName: u.name || u.email })
	},
	sender: {
		// depends only on the settings, so the answer can't reveal whether an account exists
		channel: delivery,
		send: (to, { subject, text, log }) =>
			mailSecret(typeof to === 'string' ? { email: to, name: '' } : to, subject, text, log)
	}
});

export type SessionUser = typeof auth.$User;

/** For queries/forms: redirect to /login when not logged in. */
export const requireUser = auth.requireUser;

/** For admin-only remote functions. Uses 403 so it also works in commands. */
export function requireAdmin(): SessionUser {
	const me = auth.requireUserOr401();
	if (me.role !== 'admin') error(403, 'Only admins can do this');
	return me;
}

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

/**
 * Points an account's sign-in links to a new address: signs it out everywhere
 * (except `keepSessionId`) and tells the old address.
 */
export async function setAccountEmail(
	old: { id: string; email: string; name: string },
	email: string,
	keepSessionId?: string
) {
	await db.update(account).set({ email }).where(eq(account.id, old.id));
	await auth.signOutEverywhere(old.id, keepSessionId);
	void mailEmailChanged(old, email);
}
