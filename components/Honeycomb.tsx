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

  return (
    <>
      <HoneycombGrid
        count={moments.length}
        target={215}
        timeline
        renderCaption={(i) => (
          <>
            {moments[i].date && <span className="text-[0.62rem] uppercase tracking-[0.18em]">{moments[i].date}</span>}
            <span className="text-sm leading-snug uppercase tracking-[0.2em]">{moments[i].title}</span>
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
