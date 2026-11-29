import { requestUserId, unauthorized } from "@/lib/auth";
import { buildExport } from "@/lib/account-data";

/** GET: "Download my data", one ZIP with talk-data.json and the person's voice clips. */
export async function GET(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const { filename, body } = await buildExport(userId);
  return new Response(new Blob([body as BlobPart], { type: "application/zip" }), {
    headers: { "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
  });
}
