import { assertStandInsAllowed, standInPublicUrl, standInsOn, standInUrl } from "./guard";

/**
 * Stand-in Google for end-to-end tests. Better Auth's Google provider stays as it is, with two changes while stand-ins
 * are on: the sign-in page it sends people to is the stand-in server's (an account chooser with Continue and Cancel),
 * and the code it gets back is swapped for tokens at the stand-in server. Everything after that (new account, joining
 * an existing one, a guest's work moving in, the phone app's one-time token) is Talk's real code.
 */
export const STANDIN_GOOGLE = { clientId: "100000000000-standin.apps.googleusercontent.com", clientSecret: "stand-in" };

interface Provider {
  id: string;
  createAuthorizationURL: (...args: never[]) => Promise<URL>;
  validateAuthorizationCode: (data: { code: string; codeVerifier?: string; redirectURI: string }) => Promise<unknown>;
}

export function routeGoogleToStandIn(context: Promise<{ socialProviders: Provider[] }>) {
  if (!standInsOn()) return;
  assertStandInsAllowed();
  void context.then((ctx) => {
    const google = ctx.socialProviders.find((p) => p.id === "google");
    if (!google) return;
    const original = google.createAuthorizationURL.bind(google);
    google.createAuthorizationURL = (async (...args: never[]) => {
      const real = await original(...args);
      const url = new URL(standInPublicUrl("/google/auth"));
      url.search = real.search;
      return url;
    }) as Provider["createAuthorizationURL"];
    google.validateAuthorizationCode = async ({ code, codeVerifier, redirectURI }) => {
      const res = await fetch(standInUrl("/google/token"), {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: codeVerifier ?? "", redirect_uri: redirectURI, client_id: STANDIN_GOOGLE.clientId }),
      });
      if (!res.ok) throw new Error(`Stand-in Google refused the code: HTTP ${res.status}`);
      const data = (await res.json()) as { access_token: string; id_token: string; expires_in: number; scope: string };
      return {
        tokenType: "Bearer",
        accessToken: data.access_token,
        idToken: data.id_token,
        accessTokenExpiresAt: new Date(Date.now() + data.expires_in * 1000),
        scopes: data.scope.split(" "),
      };
    };
  });
}
