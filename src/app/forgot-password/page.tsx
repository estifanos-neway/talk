import { AuthShell } from "@/components/auth-form";
import { ForgotForm } from "@/components/accounts/forms";
import { turnstileKeys } from "@/lib/accounts/config";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata = { title: "Reset your password: Talk" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="New password?">
      <Suspense fallback={null}>
        <Forgot />
      </Suspense>
    </AuthShell>
  );
}

async function Forgot() {
  await connection();
  return <ForgotForm turnstileSite={turnstileKeys()?.site} />;
}
