import { auth } from "@/lib/accounts/auth";

/** Better Auth's endpoints: sign-up, sign-in, Google's callback, email links, sign-out, sessions. */
const handle = (request: Request) => auth().handler(request);
export { handle as GET, handle as POST };
