import Link from "next/link";
import { GoogleButton } from "./accounts/forms";

/**
 * "Recording needs an account" (approved screen 35): only the desktop app asks first, because it signs in to an
 * account. Uploading a recording still works without one. Their path comes with them.
 */
export function NeedsAccount({ google, next }: { google: boolean; next: string }) {
  return (
    <div className="screen flex flex-col pt-2">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <span className="grid h-24 w-24 place-items-center rounded-full bg-olive-soft text-olive" aria-hidden>
          <svg width="36" height="36" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.4]" strokeLinecap="round">
            <path d="M5 6h14v9H5zM3 18h18" />
          </svg>
        </span>
        <h1 className="serif max-w-[12ch] text-[clamp(40px,11vw,52px)] italic">Recording needs an account.</h1>
        <p className="max-w-[32ch] text-[17px] text-muted">The desktop app signs in to your account to record your calls. Your path comes with you. You can still upload a recording without one.</p>
      </div>
      <div className="mx-auto flex w-full max-w-[400px] flex-col gap-2.5 pb-2">
        {google && <GoogleButton guest next={next} />}
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className="inline-flex min-h-[52px] items-center justify-center rounded-[7px] bg-ink px-[22px] text-[17px] font-medium text-white hover:bg-[#41413e]">
          Continue with email
        </Link>
        <Link href="/sessions/new" className="self-center py-1.5 text-[15px] underline underline-offset-[5px]">
          Upload a recording instead
        </Link>
      </div>
    </div>
  );
}
