import { PageTitle } from "@/components/gallery";
import { BackLink } from "@/components/nav";
import { UploadFlow } from "@/components/upload-flow";

export default function AddRecordingPage() {
  return (
    <div className="mx-auto max-w-[850px]">
      <BackLink href="/sessions" label="Recordings" />
      <div className="mb-8">
        <PageTitle first="Bring a" second="conversation." italic="first" />
        <p className="mt-4 max-w-md text-muted">If several people talk, you&apos;ll pick which voice is yours. Talk then finds the moments worth another listen.</p>
      </div>
      <UploadFlow />
    </div>
  );
}
