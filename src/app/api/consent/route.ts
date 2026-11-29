import { requestUserId, unauthorized } from "@/lib/auth";
import { getConsent, recordConsent, withdrawConsent } from "@/lib/db";
import { POLICY_VERSION } from "@/lib/legal/site";

/** The recording consent: GET whether the current policy version is agreed, POST to agree, DELETE to withdraw. */
export async function GET(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const consent = await getConsent(userId, "recording");
  return Response.json({ agreed: consent?.policyVersion === POLICY_VERSION, policyVersion: POLICY_VERSION, agreedAt: consent?.agreedAt ?? null });
}

export async function POST(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  await recordConsent(userId, "recording", POLICY_VERSION);
  return Response.json({ agreed: true, policyVersion: POLICY_VERSION });
}

export async function DELETE(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  await withdrawConsent(userId, "recording");
  return Response.json({ agreed: false });
}
