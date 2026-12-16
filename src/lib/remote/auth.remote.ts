import * as v from 'valibot';
import { invalid, redirect } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { command, form, query } from '$app/server';
import { createRemotes } from '@bztes/vibes-pwdless/server';
import { db } from '#lib/server/db/index.js';
import { account } from '#lib/server/db/schema.js';
import { auth, emailFree, setAccountEmail } from '#lib/server/auth.js';
import { email as emailSchema } from '#lib/schemas.js';

export const {
	requestLoginLink,
	useLoginLink,
	logout,
	sendConfirmCode,
	confirmWithCode,
	startPasskeyConfirm,
	finishPasskeyConfirm,
	getPasskeys,
	startPasskeyRegistration,
	finishPasskeyRegistration,
	renamePasskey,
	deletePasskey,
	startPasskeyLogin,
	finishPasskeyLogin
} = createRemotes(auth, { command, form, query });

/** The signed-in user (redirects to /login otherwise). */
export const getMe = query(() => auth.requireUser());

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
		const created = await db.transaction(async (tx) => {
			// Serialize concurrent sign-ups so only the first one wins.
			await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('setup'))`);
			const [existing] = await tx.select({ id: account.id }).from(account).limit(1);
			if (existing) return null;
			const [row] = await tx.insert(account).values({ email, name, role: 'admin' }).returning({
				id: account.id,
				email: account.email,
				name: account.name,
				role: account.role
			});
			return row;
		});
		if (!created) invalid('Sign-up is closed. Sign in instead.');

		console.log(`Created admin account ${email}`);
		await auth.startLogin(created);
		// straight to the account page to add a passkey
		redirect(303, '/account');
	}
);

/**
 * Needs a recent sign-in or confirmation (code to the old address or a
 * passkey), so a stolen session can't redirect the sign-in links.
 */
export const changeEmail = form(v.object({ email: emailSchema }), async (data, issue) => {
	const me = auth.requireUser();
	if (data.email === me.email) return {};
	if (!(await emailFree(data.email, me.id))) {
		invalid(issue.email('Another account uses this address'));
	}
	if (!auth.isRecentlyVerified()) return { confirm: true };
	await setAccountEmail(me, data.email, auth.currentSessionId() ?? undefined);
	void getMe().refresh();
	return { saved: true };
});
