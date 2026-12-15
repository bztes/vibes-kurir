/**
 * Passkeys (WebAuthn). A passkey is a whole login on its own: the device proves
 * possession and asks for a fingerprint, face or PIN (user verification).
 */
import { and, count, eq, sql } from 'drizzle-orm';
import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
	type AuthenticationResponseJSON,
	type RegistrationResponseJSON
} from '@simplewebauthn/server';
import { isoBase64URL, isoUint8Array } from '@simplewebauthn/server/helpers';
import { getRequestEvent } from '$app/server';
import { db } from './db';
import { credential } from './db/schema';
import { newToken } from './auth';
import { appOrigin } from './origin';
import { ExpiringMap } from './throttle';

const RP_NAME = 'Kurir';
const CHALLENGE_COOKIE = 'passkey_challenge';
const CHALLENGE_TTL = 5 * 60 * 1000;

/** The site the passkeys belong to: ORIGIN. */
export function relyingParty() {
	const origin = appOrigin();
	return { rpID: new URL(origin).hostname, origin };
}

/** WebAuthn user handle: the user id, so a device keeps one passkey per user. */
export const userHandle = (accountId: string) =>
	isoBase64URL.fromBuffer(isoUint8Array.fromUTF8String(accountId));

// --- challenges ---------------------------------------------------------------
// Kept on the server (single process), the browser only gets a random key to it.
// Each challenge works once.

const pending = new ExpiringMap<{ challenge: string; accountId: string | null }>(CHALLENGE_TTL);

function saveChallenge(challenge: string, accountId: string | null) {
	const { cookies } = getRequestEvent();
	// a new ceremony replaces this browser's earlier one (e.g. the autofill request)
	const old = cookies.get(CHALLENGE_COOKIE);
	if (old) pending.delete(old);
	const key = newToken();
	pending.set(key, { challenge, accountId });
	cookies.set(CHALLENGE_COOKIE, key, {
		path: '/',
		httpOnly: true,
		sameSite: 'strict',
		maxAge: CHALLENGE_TTL / 1000
	});
}

function takeChallenge(accountId: string | null) {
	const { cookies } = getRequestEvent();
	const key = cookies.get(CHALLENGE_COOKIE);
	cookies.delete(CHALLENGE_COOKIE, { path: '/' });
	const p = key ? pending.take(key) : undefined;
	return p && p.accountId === accountId ? p.challenge : null;
}

// --- managing ---------------------------------------------------------------

const passkeysOf = (accountId: string) =>
	and(eq(credential.accountId, accountId), eq(credential.type, 'passkey'));

const rowsOf = (accountId: string) => db.select().from(credential).where(passkeysOf(accountId));

/** The account's passkeys as WebAuthn credential descriptors. */
const descriptorsOf = async (accountId: string) =>
	(await rowsOf(accountId)).map((r) => ({
		id: r.data.credentialId,
		transports: r.data.transports
	}));

export async function listPasskeys(accountId: string) {
	const rows = await rowsOf(accountId);
	return rows
		.map((r) => ({
			id: r.id,
			name: r.data.name,
			backedUp: r.data.backedUp,
			createdAt: r.createdAt,
			lastUsedAt: r.lastUsedAt
		}))
		.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/** Credential ids the user can still sign in with (for the browser's passkey list). */
export async function acceptedCredentialIds(accountId: string) {
	return (await rowsOf(accountId)).map((r) => r.data.credentialId);
}

export async function removePasskey(accountId: string, id: string) {
	await db.delete(credential).where(and(passkeysOf(accountId), eq(credential.id, id)));
}

export async function renamePasskey(accountId: string, id: string, name: string) {
	const [row] = await db
		.select()
		.from(credential)
		.where(and(passkeysOf(accountId), eq(credential.id, id)));
	if (!row) return;
	await db
		.update(credential)
		.set({ data: { ...row.data, name } })
		.where(eq(credential.id, row.id));
}

// --- registering ------------------------------------------------------------

export async function registrationOptions(user: { id: string; email: string; name: string }) {
	const { rpID } = relyingParty();
	const options = await generateRegistrationOptions({
		rpName: RP_NAME,
		rpID,
		userID: isoUint8Array.fromUTF8String(user.id),
		userName: user.email,
		userDisplayName: user.name || user.email,
		attestationType: 'none',
		// the same device can't be added twice
		excludeCredentials: await descriptorsOf(user.id),
		authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
	});
	saveChallenge(options.challenge, user.id);
	return options;
}

/** Stores the new passkey if the browser's answer checks out. Returns false otherwise. */
export async function finishRegistration(
	accountId: string,
	response: RegistrationResponseJSON,
	name: string
) {
	const challenge = takeChallenge(accountId);
	if (!challenge) return false;
	const { rpID, origin } = relyingParty();
	const result = await verifyRegistrationResponse({
		response,
		expectedChallenge: challenge,
		expectedOrigin: origin,
		expectedRPID: rpID,
		requireUserVerification: true
	}).catch(() => null);
	if (!result?.verified) return false;

	const { credential: cred, credentialBackedUp } = result.registrationInfo;
	await db.insert(credential).values({
		accountId,
		type: 'passkey',
		data: {
			credentialId: cred.id,
			publicKey: isoBase64URL.fromBuffer(cred.publicKey),
			counter: cred.counter,
			transports: cred.transports,
			backedUp: credentialBackedUp,
			name
		}
	});
	return true;
}

// --- signing in -------------------------------------------------------------

/**
 * Options for signing in: "pick any passkey of this site", as no user is known
 * yet. With an account (confirming it's them) only that account's passkeys.
 */
export async function authenticationOptions(accountId: string | null = null) {
	const { rpID } = relyingParty();
	const options = await generateAuthenticationOptions({
		rpID,
		userVerification: 'required',
		allowCredentials: accountId ? await descriptorsOf(accountId) : undefined
	});
	saveChallenge(options.challenge, accountId);
	return options;
}

/**
 * Checks a passkey sign-in (or, with `accountId`, that account confirming it's
 * them). Returns the account id, `unknown` when the passkey isn't (or no
 * longer) registered here, or null when the check failed.
 */
export async function finishAuthentication(
	response: AuthenticationResponseJSON,
	accountId: string | null = null
) {
	const challenge = takeChallenge(accountId);
	if (!challenge) return null;
	const [row] = await db
		.select()
		.from(credential)
		.where(
			and(eq(credential.type, 'passkey'), sql`${credential.data}->>'credentialId' = ${response.id}`)
		);
	if (!row) return 'unknown' as const;
	if (accountId && row.accountId !== accountId) return null;
	const data = row.data;

	const { rpID, origin } = relyingParty();
	const result = await verifyAuthenticationResponse({
		response,
		expectedChallenge: challenge,
		expectedOrigin: origin,
		expectedRPID: rpID,
		requireUserVerification: true,
		credential: {
			id: data.credentialId,
			publicKey: isoBase64URL.toBuffer(data.publicKey),
			counter: data.counter,
			transports: data.transports
		}
	}).catch(() => null);
	if (!result?.verified) return null;

	const { newCounter, credentialBackedUp } = result.authenticationInfo;
	await db
		.update(credential)
		.set({
			data: { ...data, counter: newCounter, backedUp: credentialBackedUp },
			lastUsedAt: new Date()
		})
		.where(eq(credential.id, row.id));
	return row.accountId;
}

// --- admin ------------------------------------------------------------------

/** For people who lost their devices: removes all their passkeys. */
export async function removeAllPasskeys(accountId: string) {
	await db.delete(credential).where(passkeysOf(accountId));
}

/** Number of passkeys per account. */
export async function passkeyCounts() {
	const rows = await db
		.select({ accountId: credential.accountId, n: count() })
		.from(credential)
		.where(eq(credential.type, 'passkey'))
		.groupBy(credential.accountId);
	return new Map(rows.map((r) => [r.accountId, r.n]));
}
