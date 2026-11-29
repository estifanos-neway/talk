"use client";

import { createAuthClient } from "better-auth/react";
import { anonymousClient } from "better-auth/client/plugins";

/** Better Auth in the browser: the sign-in, sign-up and password forms call it. Same origin, so no address needed. */
export const authClient = createAuthClient({ plugins: [anonymousClient()] });
