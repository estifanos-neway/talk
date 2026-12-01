import { redirect } from "next/navigation";
import { CONTINUE_HREF } from "@/lib/curriculum/continue";

export const metadata = { title: "Continue: Talk" };

/** Where a reminder opens: Your path, the same place as Today's Continue. */
export default function ContinuePage(): never {
  redirect(CONTINUE_HREF);
}
