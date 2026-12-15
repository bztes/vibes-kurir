import * as v from 'valibot';
import { error, invalid } from '@sveltejs/kit';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { command, form, query } from '$app/server';
import { db } from '#lib/server/db/index.js';
import { account, domainManager } from '#lib/server/db/schema.js';
import { emailFree, requireAdmin } from '#lib/server/auth.js';
import { passkeyCounts, removeAllPasskeys } from '#lib/server/passkey.js';
import { setAccountEmail, signOutEverywhere } from '#lib/server/login-link.js';
import { createAccountSchema, email as emailSchema } from '#lib/schemas.js';

const id = v.pipe(v.string(), v.uuid());

export const listAccounts = query(async () => {
	requireAdmin();
	const domains = db
		.select({ accountId: domainManager.accountId, n: count().as('domain_count') })
		.from(domainManager)
		.groupBy(domainManager.accountId)
		.as('d');
	const [rows, passkeys] = await Promise.all([
		db
			.select({
				id: account.id,
				email: account.email,
				name: account.name,
				role: account.role,
				createdAt: account.createdAt,
				domains: domains.n
			})
			.from(account)
			.leftJoin(domains, eq(domains.accountId, account.id))
			.orderBy(asc(account.email)),
		passkeyCounts()
	]);
	return rows.map((r) => ({
		...r,
		domains: r.domains ?? 0,
		passkeys: passkeys.get(r.id) ?? 0
	}));
});

export const createAccount = form(createAccountSchema, async ({ email, name, admin }, issue) => {
	requireAdmin();
	if (!(await emailFree(email))) invalid(issue.email('An account with this email exists'));
	await db.insert(account).values({ email, name, role: admin ? 'admin' : 'user' });
	return { created: email };
});

/** Where an account's sign-in links go. Signs it out everywhere. */
export const setAccountEmailByAdmin = command(
	v.object({ id, email: emailSchema }),
	async ({ id, email }) => {
		requireAdmin();
		const [[old], free] = await Promise.all([
			db
				.select({ id: account.id, email: account.email, name: account.name })
				.from(account)
				.where(eq(account.id, id)),
			emailFree(email, id)
		]);
		if (!old) error(404, 'No such account');
		if (!free) error(400, 'Another account uses this address');
		if (old.email === email) return;
		await setAccountEmail(old, email);
		void listAccounts().refresh();
	}
);

export const deleteAccount = form(v.object({ id }), async ({ id }) => {
	const me = requireAdmin();
	if (id === me.id) invalid('You cannot delete your own account');
	// domains this account is the only owner of would be left without one
	const [sole] = await db
		.select({ n: count() })
		.from(domainManager)
		.where(
			and(
				eq(domainManager.accountId, id),
				eq(domainManager.role, 'owner'),
				sql`NOT EXISTS (SELECT 1 FROM domain_manager o WHERE o.domain_id = ${domainManager.domainId} AND o.role = 'owner' AND o.account_id <> ${id})`
			)
		);
	if (sole.n > 0) {
		invalid(
			'This account is the only owner of some domains. Delete them or add another owner first.'
		);
	}
	await db.delete(account).where(eq(account.id, id));
});

/** For people who lost their devices: removes all their passkeys and signs them out. */
export const resetAccountPasskeys = form(v.object({ id }), async ({ id }) => {
	requireAdmin();
	await Promise.all([removeAllPasskeys(id), signOutEverywhere(id)]);
});
