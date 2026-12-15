/** A readable message for a failed remote function call (or any thrown error). */
export function errorMessage(e: unknown, fallback = 'That did not work'): string {
	const err = e as { message?: string; body?: { message?: string } };
	return err.body?.message || err.message || fallback;
}
