import { Artwork, PageTitle } from "@/components/gallery";
import { BackLink } from "@/components/nav";
import { UploadFlow } from "@/components/upload-flow";

export default function AddRecordingPage() {
  return (
    <div className="lg:screen lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-20">
      <div className="lg:col-span-2">
        <BackLink href="/sessions" label="Recordings" />
      </div>
      <div className="mb-8 flex items-start justify-between gap-6 lg:mb-0 lg:flex-col lg:justify-start lg:gap-8">
        <div>
          <PageTitle first="Bring a" second="conversation." italic="first" />
          <p className="mt-4 max-w-md text-muted">A meeting recording, voice memo or video. If several people talk, you&apos;ll pick which voice is yours.</p>
        </div>
        <Artwork className="hidden lg:block lg:h-[240px] lg:w-full lg:max-w-[340px]" sizes="340px" />
      </div>
      <div className="lg:self-center">
        <UploadFlow />
      </div>
    </div>
  );
}
