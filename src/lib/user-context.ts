import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { findUser, multiUser, OWNER, type Account } from "./accounts";
import { OWNER_ID, readCookie, SESSION_COOKIE, userFromSessionToken } from "./session";

/**
 * Whose data a piece of server code is working on. Every database and file path goes through currentAccount(), so
 * one user's code can never open another user's data.
 *
 * Resolution, first match wins:
 * 1. An explicit scope: runAsUser() (background jobs, tests) or the account an API request authenticated as
 *    (desktop app keys), entered by authorize().
 * 2. The signed-in user of the current request, from the session cookie. Read through Next's request store so that
 *    pages, server actions and route handlers all see it without passing it around. (That store is Next internals;
 *    test/unit/user-context.test.ts and the fail-closed rule below guard against it changing.)
 * 3. Single-user mode (no accounts yet): the owner, whose data is the data folder itself, exactly as before.
 * In multi-user mode nothing falls back to the owner: no user means an error, never someone else's data.
 */
const scope = new AsyncLocalStorage<Account>();

export class NoUserError extends Error {
  constructor() {
    super("No signed-in user for this request.");
  }
}

/** Runs fn (and everything it starts, including later async work) as this account. */
export function runAsUser<T>(account: Account, fn: () => T): T {
  return scope.run(account, fn);
}

/** For a request handler that has just authenticated: the rest of this request runs as this account. */
export function enterAsUser(account: Account) {
  scope.enterWith(account);
}

/** The account id in the current request's session cookie, if any (undefined outside a request). */
function cookieUserId(): string | null | undefined {
  let header: string | null = null;
  try {
    const store = workUnitAsyncStorage.getStore() as { headers?: { get?: (k: string) => string | null } } | undefined;
    if (store?.headers && typeof store.headers.get === "function") header = store.headers.get("cookie");
  } catch {
    return undefined;
  }
  return userFromSessionToken(readCookie(header, SESSION_COOKIE));
}

export function currentAccount(): Account {
  const explicit = scope.getStore();
  if (explicit) return explicit;
  const id = cookieUserId();
  if (!multiUser()) {
    // Single-user: the owner, as always. A member's cookie (left from before a rollback) gets nothing.
    if (id && id !== OWNER_ID) throw new NoUserError();
    return OWNER;
  }
  const signedIn = id ? findUser(id) : null;
  if (signedIn) return signedIn;
  throw new NoUserError();
}

/** A path inside the current account's data folder. */
export const userPath = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ currentAccount().dir, ...parts);

/** The current account, or null when there's none (for pages that work signed out). */
export function maybeAccount(): Account | null {
  try {
    return currentAccount();
  } catch (e) {
    if (e instanceof NoUserError) return null;
    throw e;
  }
}

/** Work started with next/server's after() keeps running as the account that started it. */
export function asCurrentUser<T>(fn: () => T): () => T {
  const account = currentAccount();
  return () => runAsUser(account, fn);
}
