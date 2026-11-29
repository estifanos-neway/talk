/** "Account" with a small lock: a feature a guest can unlock by making an account, never a broken button. */
export function AccountBadge() {
  return (
    <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-tint px-2.5 py-1 text-[13px] text-muted">
      <svg width="11" height="12" viewBox="0 0 12 14" className="fill-none stroke-current stroke-[1.5]" aria-hidden>
        <rect x="1.5" y="6" width="9" height="7" rx="1.5" />
        <path d="M3.5 6V4.5a2.5 2.5 0 0 1 5 0V6" />
      </svg>
      Account
    </span>
  );
}
