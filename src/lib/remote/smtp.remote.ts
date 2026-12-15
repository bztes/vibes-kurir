import * as v from 'valibot';
import { error } from '@sveltejs/kit';
import { command, query } from '$app/server';
import { requireAdmin } from '#lib/server/auth.js';
import { smtpTransport } from '#lib/server/mail.js';
import { getSmtpSettings, setSmtpSettings, type SmtpSettings } from '#lib/server/settings.js';

const MASK = '••••••••';

/** Mail server for sign-in links and confirmation codes. The password never leaves the server. */
export const getSmtp = query(async () => {
	requireAdmin();
	const smtp = await getSmtpSettings();
	return smtp && { ...smtp, password: smtp.password ? MASK : '' };
});

const SmtpSchema = v.object({
	host: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter the SMTP host')),
	port: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(65535)),
	secure: v.boolean(),
	username: v.optional(v.pipe(v.string(), v.trim())),
	password: v.optional(v.string()),
	from: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter the sender address'))
});

/** keeps the stored password when the masked placeholder is sent back */
async function withPassword(next: SmtpSettings): Promise<SmtpSettings> {
	if (next.password !== MASK) return next;
	return { ...next, password: (await getSmtpSettings())?.password };
}

/** `null` removes the mail server: links and codes go to the log again. */
export const saveSmtp = command(v.nullable(SmtpSchema), async (input) => {
	requireAdmin();
	await setSmtpSettings(input && (await withPassword(input)));
	void getSmtp().refresh();
});

/** Connects and logs in, without sending anything. */
export const verifySmtp = command(SmtpSchema, async (input) => {
	requireAdmin();
	try {
		await smtpTransport(await withPassword(input)).verify();
	} catch (e) {
		error(400, errorMessage(e));
	}
});

/** A readable message; connection errors to several addresses come as an AggregateError without one. */
function errorMessage(e: unknown): string {
	if (e instanceof AggregateError && !e.message && e.errors.length)
		return errorMessage(e.errors[0]);
	return e instanceof Error ? e.message || e.name : String(e);
}
