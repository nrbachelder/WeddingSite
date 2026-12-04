"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { newestFirst, tintFor, type Moment } from "@/lib/timeline";
import HoneycombGrid from "./HoneycombGrid";
import Lightbox from "./Lightbox";

export default function Honeycomb({ moments: source }: { moments: Moment[] }) {
  const [open, setOpen] = useState<number | null>(null);
  // Both the intro honeycomb and the scrolling timeline run newest to oldest
  const moments = useMemo(() => newestFirst(source), [source]);
  // Best photos of the two of us lead the intro honeycomb, out of date order
  const featured = useMemo(
    () =>
      moments
        .map((m, i) => ({ f: m.featured, i }))
        .filter((x) => x.f !== undefined)
        .sort((a, b) => a.f! - b.f!)
        .map((x) => x.i),
    [moments],
  );

  return (
    <>
      <HoneycombGrid
        count={moments.length}
        target={215}
        timeline
        featured={featured}
        renderCaption={(i) => (
          <>
            {moments[i].date && <span className="text-[0.62rem] uppercase tracking-[0.18em]">{moments[i].date}</span>}
            <span className="text-xs leading-snug uppercase tracking-[0.08em] md:text-sm md:tracking-[0.2em]">{moments[i].title}</span>
          </>
        )}
        tint={(i) => tintFor(i + 3)}
        label={(i) => `${moments[i].date}: ${moments[i].title}. Open photo.`}
        onSelect={setOpen}
        renderTile={(i, w) => {
          const m = moments[i];
          return m.image ? (
            <Image
              src={m.image}
              alt={m.alt ?? m.title}
              fill
              loading="eager"
              sizes={`(max-width: 767px) 50vw, ${Math.ceil(w * 1.3)}px`}
              className="object-cover"
              style={{ objectPosition: m.focal ?? "50% 50%" }}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center px-10 font-serif text-lg italic text-paper">
              {m.title}
            </span>
          );
        }}
      />

      {open !== null && <Lightbox moments={moments} index={open} onChange={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
