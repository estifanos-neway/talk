/** Better Auth's error codes in Talk's words. */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match. Try again, or reset your password.",
  INVALID_EMAIL: "Enter a valid email address.",
  INVALID_PASSWORD: "That password isn't right.",
  USER_ALREADY_EXISTS: "There's already an account with that email. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There's already an account with that email. Sign in instead.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters for the password.",
  PASSWORD_TOO_LONG: "That password is too long. Use at most 128 characters.",
  INVALID_TOKEN: "That link has expired or was already used. Ask for a new one.",
  TOKEN_EXPIRED: "That link has expired. Ask for a new one.",
  MISSING_RESPONSE: "Wait for the check under the form to finish, then try again.",
  VERIFICATION_FAILED: "The check that you're a person didn't pass. Try again.",
};

export function messageFor(error: { code?: string; message?: string; status?: number } | null | undefined): string {
  if (!error) return "";
  if (error.status === 429) return "Too many tries from here. Wait a few minutes, then try again.";
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  return "Something went wrong. Try again.";
}
