import { hashPassword, verifyPassword } from "better-auth/crypto";

/**
 * Password hashing (scrypt, about 0.1 s of CPU each) runs on Node's small shared thread pool, the same few threads that
 * read files and look up addresses for every page. A burst of sign-ups used to fill them all, so pages queued behind
 * the hashes (11 s once, in the TAL-19 load test). Letting only a couple of hashes run at once keeps threads free for
 * pages; extra sign-ups wait their turn here instead, at the same overall pace.
 */
const MAX_AT_ONCE = Math.max(1, Number(process.env.PASSWORD_HASH_CONCURRENCY) || 2);

let running = 0;
const waiting: (() => void)[] = [];

export async function gated<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MAX_AT_ONCE) await new Promise<void>((r) => waiting.push(r));
  else running++;
  try {
    return await work();
  } finally {
    // Hand the slot straight to the next in line (running stays the same), or give it back.
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

export const gatedPassword = {
  hash: (password: string) => gated(() => hashPassword(password)),
  verify: (data: { hash: string; password: string }) => gated(() => verifyPassword(data)),
};
