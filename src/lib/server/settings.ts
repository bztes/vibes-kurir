/** Settings admins change in the UI, stored in the `setting` table. */
import { eq } from 'drizzle-orm';
import { db } from './db';
import { setting } from './db/schema';

/** Mail server for Kurir's own emails (sign-in links, confirmation codes). */
export interface SmtpSettings {
	host: string;
	port: number;
	/** TLS from the start (port 465); otherwise STARTTLS when the server offers it */
	secure: boolean;
	username?: string;
	password?: string;
	from: string;
}

/** Read once, then kept in memory (single process); `setSmtpSettings` replaces it. */
let smtp: Promise<SmtpSettings | null> | undefined;

export function getSmtpSettings(): Promise<SmtpSettings | null> {
	smtp ??= db
		.select()
		.from(setting)
		.where(eq(setting.key, 'smtp'))
		.then(([row]) => (row?.value as SmtpSettings | undefined) ?? null)
		.catch((e) => {
			smtp = undefined; // try again next time
			throw e;
		});
	return smtp;
}

/** `null` removes the mail server: secrets go to the log again. */
export async function setSmtpSettings(value: SmtpSettings | null) {
	if (!value) {
		await db.delete(setting).where(eq(setting.key, 'smtp'));
	} else {
		await db
			.insert(setting)
			.values({ key: 'smtp', value })
			.onConflictDoUpdate({ target: setting.key, set: { value } });
	}
	smtp = Promise.resolve(value);
}
