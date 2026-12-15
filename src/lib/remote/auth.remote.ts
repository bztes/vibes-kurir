import * as v from 'valibot';
import { error, invalid, redirect } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { command, form, query } from '$app/server';
import { db } from '#lib/server/db/index.js';
import { account } from '#lib/server/db/schema.js';
import {
	currentSessionId,
	destroySession,
	emailFree,
	isRecentlyVerified,
	markVerified,
	requireUser,
	requireUserOr401,
	safeNext,
	startLogin
} from '#lib/server/auth.js';
import { redeemLoginLink, sendLoginLink, setAccountEmail } from '#lib/server/login-link.js';
import { checkConfirmCode, mailConfirmCode } from '#lib/server/confirm-code.js';
import { penalty } from '#lib/server/throttle.js';
import { email as emailSchema } from '#lib/schemas.js';

export const getMe = query(() => requireUser());

async function hasAccounts() {
	const [row] = await db.select({ id: account.id }).from(account).limit(1);
	return !!row;
}

/** True until the first account exists. The login page then shows the sign-up form. */
export const needsSetup = query(async () => !(await hasAccounts()));

/** First sign-up: creates the admin account. Closed as soon as any account exists. */
export const setup = form(
	v.object({
		email: emailSchema,
		name: v.optional(v.pipe(v.string(), v.trim()), '')
	}),
	async ({ email, name }) => {
		const id = await db.transaction(async (tx) => {
			// Serialize concurrent sign-ups so only the first one wins.
			await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('setup'))`);
			const [existing] = await tx.select({ id: account.id }).from(account).limit(1);
			if (existing) return null;
			const [row] = await tx
				.insert(account)
				.values({ email, name, role: 'admin' })
				.returning({ id: account.id });
			return row.id;
		});
		if (!id) invalid('Sign-up is closed. Sign in instead.');

		console.log(`Created admin account ${email}`);
		await startLogin(id);
		// straight to the account page to add a passkey
		redirect(303, '/account');
	}
);

/** Sends a sign-in link to an email address. */
export const requestLoginLink = form(
	v.object({ email: emailSchema, to: v.optional(v.string()) }),
	async (data) => {
		const { wait, via } = await sendLoginLink(data.email, safeNext(data.to));
		if (wait > 0) invalid(`Too many sign-in links. Try again in ${wait} min.`);
		return { via };
	}
);

/** Second step of a sign-in link: the button on /login/link (mail scanners only GET it). */
export const useLoginLink = form(v.object({ token: v.string() }), async ({ token }) => {
	const found = await redeemLoginLink(token);
	if (!found) {
		await penalty();
		invalid('This link is used up or expired. Ask for a new one.');
	}
	await startLogin(found.accountId);
	redirect(303, safeNext(found.next));
});

export const logout = form(async () => {
	await destroySession();
	redirect(303, '/login');
});

/** "Confirm it's you" by email: sends a 6-digit code. */
export const sendConfirmCode = command(async () => {
	const { wait, via } = await mailConfirmCode(requireUserOr401());
	if (wait > 0) error(429, `Too many codes. Try again in ${wait} min.`);
	return { via };
});

export const confirmWithCode = command(v.string(), async (code) => {
	requireUserOr401();
	if (!(await checkConfirmCode(code))) error(400, 'Wrong or expired code');
	await markVerified();
});

/**
 * Needs a recent sign-in or confirmation (code to the old address or a
 * passkey), so a stolen session can't redirect the sign-in links.
 */
export const changeEmail = form(v.object({ email: emailSchema }), async (data, issue) => {
	const me = requireUser();
	if (data.email === me.email) return {};
	if (!(await emailFree(data.email, me.id))) {
		invalid(issue.email('Another account uses this address'));
	}
	if (!(await isRecentlyVerified())) return { confirm: true };
	await setAccountEmail(me, data.email, currentSessionId() ?? '');
	void getMe().refresh();
	return { saved: true };
});
