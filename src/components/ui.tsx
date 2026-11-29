/** A recording's date (and time), in the reader's own format. */
export function formatDate(iso: string, withTime = true) {
  return new Date(iso).toLocaleString(undefined, withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
}
