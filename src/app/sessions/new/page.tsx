import { Artwork, PageTitle } from "@/components/gallery";
import { UploadFlow } from "@/components/upload-flow";

export default function AddRecordingPage() {
  return (
    <div className="screen flex flex-col lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-20">
      <div className="lg:col-span-2">
      </div>
      <div className="mb-8 flex items-start justify-between gap-6 lg:mb-0 lg:flex-col lg:justify-start lg:gap-8">
        <div>
          <PageTitle first="Bring a" second="conversation." italic="first" />
          <p className="mt-4 max-w-md text-muted">A meeting recording, voice memo or video. If several people talk, you&apos;ll pick which voice is yours.</p>
        </div>
        <Artwork className="hidden lg:block lg:h-[240px] lg:w-full lg:max-w-[340px]" sizes="340px" />
      </div>
      <div className="flex flex-1 flex-col lg:flex-none lg:self-center">
        <UploadFlow />
      </div>
    </div>
  );
}
