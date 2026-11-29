/** Same-site paths only, so a sign-in link can't send someone to another site afterwards. */
export const safeNext = (next?: string | null) => (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
