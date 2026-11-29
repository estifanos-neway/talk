import Link from "next/link";

export interface LimitInfo {
  code: string;
  action: { label: string; href: string } | null;
}

/** A limit stopped something: what happened, in a sentence, and the one thing to do about it. */
export function LimitNotice({ message, action }: { message: string; action?: LimitInfo["action"] }) {
  return (
    <div className="max-w-sm rounded-[7px] bg-tint px-5 py-4 text-left" role="alert">
      <p className="text-[15px] leading-[1.45] text-ink">{message}</p>
      {action && (
        <Link href={action.href} className="mt-3 inline-block rounded-[7px] bg-ink px-4 py-2 text-[15px] font-medium text-white hover:bg-[#41413e]">
          {action.label}
        </Link>
      )}
    </div>
  );
}
