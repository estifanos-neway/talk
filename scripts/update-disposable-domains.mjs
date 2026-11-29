// Refreshes the list of throwaway email domains that can't be used to sign up (src/lib/accounts/disposable-domains.json).
// Source: https://github.com/disposable-email-domains/disposable-email-domains (CC0). Run now and then, commit the result.
import { writeFileSync } from "node:fs";

const SOURCE = "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf";
const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`Download failed: ${res.status}`);
const domains = [...new Set((await res.text()).split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith("#")))].sort();
writeFileSync(new URL("../src/lib/accounts/disposable-domains.json", import.meta.url), JSON.stringify(domains) + "\n");
console.log(`Saved ${domains.length} domains.`);
