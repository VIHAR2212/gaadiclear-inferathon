"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CommercialPlayer } from "@/components/CommercialPlayer";
import { parseCommercialQueryParams } from "@/lib/commercial/storyboard";

function CommercialRouteInner() {
  const searchParams = useSearchParams();
  const { cleanMode, autoBgAudio } = parseCommercialQueryParams(searchParams);

  const rawTime = searchParams.get("t");
  const initialTimeSec = rawTime ? Number.parseFloat(rawTime) : 0;
  const startPaused =
    searchParams.get("paused") === "1" || searchParams.get("paused") === "true";

  return (
    <CommercialPlayer
      cleanMode={cleanMode}
      autoBgAudio={autoBgAudio}
      initialTimeSec={Number.isFinite(initialTimeSec) ? initialTimeSec : 0}
      startPaused={startPaused}
    />
  );
}

export default function CommercialPage() {
  return (
    <Suspense
      fallback={
        <div className="w-screen h-screen bg-[#000000] flex items-center justify-center text-white/60 font-mono text-xs">
          Loading GaadiClear Product Film…
        </div>
      }
    >
      <CommercialRouteInner />
    </Suspense>
  );
}
