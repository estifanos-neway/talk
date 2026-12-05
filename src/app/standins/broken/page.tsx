import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { standInRefusal, standInsOn } from "@/lib/standins/guard";
import { BreaksInBrowser } from "./breaks";

/**
 * End-to-end tests only (TALK_STANDINS=1 on a local test stack; "Nothing here" everywhere else): a page that breaks in
 * the browser once it has loaded, so the journey can check Talk's error screen and that the error reaches app_errors.
 */
export default function BrokenForTests() {
  return (
    <Suspense fallback={null}>
      <Broken />
    </Suspense>
  );
}

async function Broken() {
  await connection(); // decided per request, never prerendered
  if (!standInsOn() || standInRefusal()) notFound();
  return <BreaksInBrowser />;
}
