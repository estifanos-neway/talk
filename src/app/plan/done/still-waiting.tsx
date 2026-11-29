"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Looks again every few seconds for up to a minute while Stripe confirms a payment. */
export function StillWaiting() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const timer = setInterval(() => {
      if (++n > 20) return clearInterval(timer);
      router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [router]);
  return <p className="text-[14px] text-muted">Checking again every few seconds.</p>;
}
