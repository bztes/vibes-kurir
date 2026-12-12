import * as v from 'valibot';
import { invalid, redirect } from '@sveltejs/kit';
import { eq, sql } from 'drizzle-orm';
import { form, query } from '$app/server';
import { db } from '#lib/server/db/index.js';
import { account } from '#lib/server/db/schema.js';
import {
	checkLogin,
	checkUserPassword,
	destroySession,
	endOtherSessions,
	recordMfaFailure,
	requireStage,
	requireUser,
	safeNext,
	startLogin,
	upgradeSession
} from '#lib/server/auth.js';
import { hashPassword } from '#lib/server/password.js';
import { verifySecondFactor } from '#lib/server/totp.js';
import { changePasswordSchema, email as emailSchema, password } from '#lib/schemas.js';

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
		name: v.optional(v.pipe(v.string(), v.trim()), ''),
		_password: password
	}),
	async ({ email, name, _password }) => {
		const passwordHash = await hashPassword(_password);
		const id = await db.transaction(async (tx) => {
			// Serialize concurrent sign-ups so only the first one wins.
			await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('setup'))`);
			const [existing] = await tx.select({ id: account.id }).from(account).limit(1);
			if (existing) return null;
			const [row] = await tx
				.insert(account)
				.values({ email, name, role: 'admin', passwordHash })
				.returning({ id: account.id });
			return row.id;
		});
		if (!id) invalid('Sign-up is closed. Sign in instead.');

		console.log(`Created admin account ${email}`);
		redirect(303, await startLogin(id));
	}
);

export const login = form(
	v.object({
		email: v.pipe(v.string(), v.trim(), v.toLowerCase(), v.nonEmpty('Enter your email')),
		_password: v.pipe(v.string(), v.nonEmpty('Enter your password')),
		to: v.optional(v.string())
	}),
	async (data) => {
		const found = await checkLogin(data.email, data._password);
		if (!found) invalid('Wrong email or password');
		redirect(303, await startLogin(found.id, safeNext(data.to)));
	}
);

/** Second login step: TOTP code or recovery code. */
export const verifyLogin = form(
	v.object({ _code: v.string(), to: v.optional(v.string()) }),
	async (data) => {
		const pending = requireStage('mfa');
		if (!(await verifySecondFactor(pending.id, data._code))) {
			if (!(await recordMfaFailure())) redirect(303, '/login');
			invalid('Wrong code');
		}
		await upgradeSession();
		redirect(303, safeNext(data.to));
	}
);

export const logout = form(async () => {
	await destroySession();
	redirect(303, '/login');
});

export const changePassword = form(changePasswordSchema, async ({ _current, _password }, issue) => {
	const me = requireUser();
	if (!(await checkUserPassword(me.id, _current))) {
		invalid(issue._current('Current password is wrong'));
	}
	await db
		.update(account)
		.set({ passwordHash: await hashPassword(_password) })
		.where(eq(account.id, me.id));
	await endOtherSessions(me.id);
	return { saved: true };
});
