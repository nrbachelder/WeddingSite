"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { newestFirst, tintFor, type Moment } from "@/lib/timeline";
import HoneycombGrid from "./HoneycombGrid";
import Lightbox from "./Lightbox";
import PhotoWeb from "./PhotoWeb";
import Reveal from "./Reveal";

/*
  Our Story, top to bottom:
  - the cover: a row of photos (`cover` ids, oldest to newest, ending with the engagement)
  - "Our story & our people": every photo in one still web (our favorites first), then the
    timeline of every photo, newest to oldest, each with its caption
  Tapping any photo opens its card.
*/
export default function Honeycomb({ moments: source, cover = [] }: { moments: Moment[]; cover?: string[] }) {
  // The open card and the slideshow it belongs to (indices into moments): the cover photos have
  // their own slideshow of just those six; every other photo steps through the whole story
  const [open, setOpen] = useState<{ list: number[]; at: number } | null>(null);
  const moments = useMemo(() => newestFirst(source), [source]);
  // Favorites (indices into moments), best first by their "featured" rank
  const favorites = useMemo(
    () =>
      moments
        .map((m, i) => ({ f: m.featured, i }))
        .filter((x) => x.f !== undefined && !cover.includes(moments[x.i].id))
        .sort((a, b) => a.f! - b.f!)
        .map((x) => x.i),
    [moments, cover],
  );
  const allPhotos = useMemo(() => moments.map((_, i) => i), [moments]);
  const coverPhotos = useMemo(() => cover.map((id) => moments.findIndex((m) => m.id === id)).filter((i) => i >= 0), [moments, cover]);
  // Cover years light up in order, oldest first, over the first half screen of scrolling
  // ...and while they do, the photo whose year just lit up is enlarged (hover takes over)
  const [lit, setLit] = useState(0);
  const [scrolling, setScrolling] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const p = Math.min(1, window.scrollY / (window.innerHeight * 0.45));
      setLit(Math.ceil(p * coverPhotos.length));
      setScrolling(p > 0 && p < 1);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [coverPhotos.length]);

  // Enlarge the active cover photo and push the others away from it, like the honeycombs below
  const strip = useRef<HTMLDivElement>(null);
  const zoomed = hovered ?? (scrolling && lit > 0 ? lit - 1 : null);
  useLayoutEffect(() => {
    const items = [...(strip.current?.querySelectorAll<HTMLElement>(".cover-item") ?? [])];
    const center = (el: HTMLElement) => [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetWidth / 2];
    const target = zoomed === null ? null : items[zoomed];
    items.forEach((el) => {
      if (!target) {
        ["--tx", "--ty", "--s"].forEach((v) => el.style.removeProperty(v));
        return;
      }
      if (el === target) {
        el.style.setProperty("--tx", "0px");
        el.style.setProperty("--ty", "0px");
        el.style.setProperty("--s", "1.22");
        return;
      }
      const [x0, y0] = center(target);
      const [x, y] = center(el);
      const dist = Math.hypot(x - x0, y - y0) || 1;
      const near = dist < el.offsetWidth * 1.6;
      // Neighbors move aside by the zoomed photo's growth; farther ones just a little
      const push = target.offsetWidth * (near ? 0.14 : 0.06);
      el.style.setProperty("--tx", `${((x - x0) / dist) * push}px`);
      el.style.setProperty("--ty", `${((y - y0) / dist) * push}px`);
      el.style.setProperty("--s", near ? "0.9" : "0.95");
    });
  }, [zoomed]);

  const photo = (m: Moment, sizes: string, lazy: boolean) =>
    m.image ? (
      <Image
        src={m.image}
        alt={m.alt ?? m.title}
        fill
        loading={lazy ? "lazy" : "eager"}
        sizes={sizes}
        className="object-cover"
        style={{ objectPosition: m.focal ?? "50% 50%" }}
      />
    ) : (
      <span className="flex h-full w-full items-center justify-center px-10 font-serif text-lg italic text-paper">{m.title}</span>
    );

  return (
    <>
      <section className="dark-layer -mx-4 flex flex-col items-center px-4 pt-8 pb-10 sm:pt-10 sm:pb-12 md:-mx-8 md:px-8">
        <div className="fade-up mb-6 px-2 text-center sm:mb-8">
          <Divider />
          <h2 className="font-light text-base text-balance uppercase tracking-[0.25em] sm:text-2xl sm:tracking-[0.3em]">Come celebrate 10 years of us</h2>
        </div>
        <div ref={strip} className={`cover-strip ${zoomed !== null ? "has-zoom" : ""}`} onMouseLeave={() => setHovered(null)}>
          {coverPhotos.map((i, k) => (
            <div key={i} className="fade-up cover-item" style={{ animationDelay: `${100 + k * 140}ms` }}>
              <div className={`cover-move ${zoomed === k ? "is-zoomed" : ""}`} onMouseEnter={() => setHovered(k)}>
              <button
                type="button"
                aria-label={`${moments[i].title}. Open photo.`}
                className="cover-hex"
                onClick={() => setOpen({ list: coverPhotos, at: k })}
              >
                <span className="cover-hex-photo">{photo(moments[i], "(max-width: 767px) 34vw, 220px", false)}</span>
              </button>
              <span className={`cover-year ${k < lit ? "is-lit" : ""}`}>{moments[i].date.match(/\d{4}/)?.[0]}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="story" className="pt-16 sm:pt-20">
        <Reveal className="mb-6 text-center sm:mb-8">
          <Divider />
          <h2 className="font-light text-base text-balance uppercase tracking-[0.25em] sm:text-2xl sm:tracking-[0.3em]">Our story &amp; our people</h2>
        </Reveal>
        {/* Every photo in one web (favorites first), then the timeline below it */}
        <PhotoWeb
          count={moments.length}
          featured={favorites}
          label={(i) => `${moments[i].date}: ${moments[i].title}. Open photo.`}
          onSelect={(i) => setOpen({ list: allPhotos, at: i })}
          renderTile={(i, w) => photo(moments[i], `(max-width: 767px) 12vw, ${Math.ceil(w * 1.5)}px`, true)}
        />
        <div className="mt-16 sm:mt-24" />
        <HoneycombGrid
          count={moments.length}
          target={215}
          timeline
          renderCaption={(i) => (
            <>
              {moments[i].date && <span className="text-[0.62rem] uppercase tracking-[0.18em]">{moments[i].date}</span>}
              <span className="text-xs leading-snug uppercase tracking-[0.08em] md:text-sm md:tracking-[0.2em]">{moments[i].title}</span>
            </>
          )}
          tint={(i) => tintFor(i + 3)}
          label={(i) => `${moments[i].date}: ${moments[i].title}. Open photo.`}
          onSelect={(i) => setOpen({ list: allPhotos, at: i })}
          renderTile={(i, w) => photo(moments[i], `(max-width: 767px) 50vw, ${Math.ceil(w * 1.3)}px`, true)}
        />
      </section>

      {open && (
        <Lightbox
          moments={open.list.map((i) => moments[i])}
          index={open.at}
          onChange={(at) => setOpen({ ...open, at })}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

// A fine line, a small outlined hexagon, and another line, centered above each section heading
function Divider() {
  return (
    <div aria-hidden="true" className="mx-auto mb-4 flex items-center justify-center gap-3 opacity-80">
      <span className="h-px w-14 bg-ink/50 sm:w-20" />
      <svg width="14" height="16" viewBox="0 0 14 16" className="text-ink">
        <polygon points="7,0.75 13.25,4.375 13.25,11.625 7,15.25 0.75,11.625 0.75,4.375" fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>
      <span className="h-px w-14 bg-ink/50 sm:w-20" />
    </div>
  );
}
