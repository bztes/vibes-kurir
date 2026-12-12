/**
 * Slows down and blocks guessing of secrets (password, PIN, second factor). Single process:
 * keeping the counters in memory is enough.
 */

/** Every wrong guess waits this long before it is answered. */
export const penalty = () => new Promise((r) => setTimeout(r, 500));

type Entry = { failures: number; blockedUntil: number; lastFailure: number };

export class Throttle {
	/** Ordered by last failure (oldest first), so stale entries can be dropped from the front. */
	#entries = new Map<string, Entry>();

	/** `max` wrong guesses in a row for one key block it for `blockMs`. */
	constructor(
		private readonly max: number,
		private readonly blockMs: number
	) {}

	/** ms until the key may guess again, 0 when it is not blocked. */
	blockedMs(key: string) {
		return Math.max(0, (this.#entries.get(key)?.blockedUntil ?? 0) - Date.now());
	}

	succeed(key: string) {
		this.#entries.delete(key);
	}

	async fail(key: string) {
		await penalty();
		const now = Date.now();
		this.#evictStale(now);
		const entry = this.#entries.get(key) ?? { failures: 0, blockedUntil: 0, lastFailure: 0 };
		if (++entry.failures >= this.max) {
			entry.failures = 0;
			entry.blockedUntil = now + this.blockMs;
		}
		entry.lastFailure = now;
		this.#entries.delete(key); // re-insert at the end to keep the order
		this.#entries.set(key, entry);
	}

	/** Forgets keys that are no longer blocked and haven't failed for `blockMs`. */
	#evictStale(now: number) {
		for (const [key, entry] of this.#entries) {
			if (now - entry.lastFailure < this.blockMs) break;
			this.#entries.delete(key);
		}
	}
}
