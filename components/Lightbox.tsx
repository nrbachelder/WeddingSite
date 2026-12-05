"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Moment } from "@/lib/timeline";

type Props = {
  moments: Moment[];
  index: number;
  onChange: (i: number) => void;
  onClose: () => void;
};

export default function Lightbox({ moments, index, onChange, onClose }: Props) {
  const m = moments[index];
  // Which way the new card slides in from: 1 = from the right (next), -1 = from the left (prev)
  const [dir, setDir] = useState(0);
  const prev = () => {
    setDir(-1);
    onChange((index - 1 + moments.length) % moments.length);
  };
  const next = () => {
    setDir(1);
    onChange((index + 1) % moments.length);
  };
  // Swipe left/right on the card for next/prev (a mostly sideways drag of at least 50px)
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || moments.length < 2) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) next();
    else prev();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={m.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-plum/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        key={m.id}
        className={`relative flex max-h-full w-full max-w-3xl flex-col overflow-hidden bg-paper shadow-2xl ${
          dir > 0 ? "card-in-right" : dir < 0 ? "card-in-left" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div className="relative aspect-[4/3] w-full shrink bg-[#f3ebe8]">
          {m.image ? (
            <Image src={m.image} alt={m.alt ?? m.title} fill sizes="768px" className="object-contain" />
          ) : (
            <span className="flex h-full items-center justify-center font-serif text-2xl italic text-ink/50">Photo coming soon</span>
          )}
        </div>
        <div className="px-6 py-5 sm:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-ink">{m.date}</p>
          <h2 className="mt-1 text-xl uppercase tracking-[0.2em] text-ink">{m.title}</h2>
          <p className="mt-2 leading-relaxed text-ink">{m.caption}</p>
          <div className="mt-4 flex items-center justify-between text-sm tracking-[0.2em] text-muted">
            <button onClick={prev} className="hover:text-ink">← PREV</button>
            <span>
              {index + 1} / {moments.length}
            </span>
            <button onClick={next} className="hover:text-ink">NEXT →</button>
          </div>
        </div>
        {/* Close: a dark round button so it shows up over any photo */}
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white shadow-md backdrop-blur-sm transition hover:bg-black/75"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
