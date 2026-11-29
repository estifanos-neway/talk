import Link from "next/link";

export function LegalLinks() {
  return (
    <p className="text-[13px] text-muted">
      <Link href="/privacy" className="underline underline-offset-4">
        Privacy policy
      </Link>
      <span className="mx-2" aria-hidden>
        /
      </span>
      <Link href="/terms" className="underline underline-offset-4">
        Terms of use
      </Link>
    </p>
  );
}
