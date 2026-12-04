"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { newestFirst, tintFor, type Moment } from "@/lib/timeline";
import HoneycombGrid from "./HoneycombGrid";
import Lightbox from "./Lightbox";
import Reveal from "./Reveal";

/*
  Our Story, top to bottom:
  - the cover: a row of photos (`cover` ids, oldest to newest, ending with the engagement)
  - our favorite photos of the two of us in one honeycomb (cover photos left out)
  - "Our story & our people": every photo, shuffled (same order every visit)
  Tapping any photo opens its card.
*/
export default function Honeycomb({ moments: source, cover = [] }: { moments: Moment[]; cover?: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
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
  // On phones the favorites also enlarge one by one as they scroll past (desktop: on hover).
  // Phones show the favorites in rows of 5 and 4, so a few are left out (picked by a fixed shuffle)
  // to end on a full row and keep the honeycomb symmetrical
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const shownFavorites = useMemo(() => {
    if (!mobile) return favorites;
    let fit = 0;
    for (let rows = 1, total = 5; total <= favorites.length; rows++, total += rows % 2 ? 5 : 4) fit = total;
    const cut = new Set(shuffled(favorites.length, 530).slice(0, favorites.length - fit));
    return favorites.filter((_, k) => !cut.has(k));
  }, [favorites, mobile]);
  // The story in a shuffled order that is the same on every visit (a fixed-seed shuffle)
  const story = useMemo(() => shuffled(moments.length, 20270530), [moments.length]);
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
                onClick={() => setOpen(i)}
              >
                <span className="cover-hex-photo">{photo(moments[i], "(max-width: 767px) 34vw, 220px", false)}</span>
              </button>
              <span className={`cover-year ${k < lit ? "is-lit" : ""}`}>{moments[i].date.match(/\d{4}/)?.[0]}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="favorites" className="pt-10 sm:pt-12">
        <Reveal className="mb-6 text-center sm:mb-8">
          <Divider />
          <h2 className="font-light text-base text-balance uppercase tracking-[0.25em] sm:text-2xl sm:tracking-[0.3em]">2017 &ndash; 2027</h2>
        </Reveal>
        <Reveal still>
          <HoneycombGrid
            count={shownFavorites.length}
            target={215}
            timeline
            overview
            zoomOnScroll={mobile}
            tint={(k) => tintFor(k + 3)}
            label={(k) => `${moments[shownFavorites[k]].title}. Open photo.`}
            onSelect={(k) => setOpen(shownFavorites[k])}
            renderTile={(k, w) => photo(moments[shownFavorites[k]], `(max-width: 767px) 25vw, ${Math.ceil(w * 1.4)}px`, false)}
          />
        </Reveal>
      </section>

      <section id="story" className="dark-layer mt-14 -mx-4 px-4 pt-12 pb-[40vh] sm:mt-20 sm:pt-16 md:-mx-8 md:px-8">
        <Reveal className="mb-10 text-center sm:mb-12">
          <Divider />
          <h2 className="font-light text-base text-balance uppercase tracking-[0.25em] sm:text-2xl sm:tracking-[0.3em]">Our story &amp; our people</h2>
        </Reveal>
        <HoneycombGrid
          count={moments.length}
          target={215}
          timeline
          renderCaption={(k) => (
            <>
              {moments[story[k]].date && <span className="text-[0.62rem] uppercase tracking-[0.18em]">{moments[story[k]].date}</span>}
              <span className="text-xs leading-snug uppercase tracking-[0.08em] md:text-sm md:tracking-[0.2em]">{moments[story[k]].title}</span>
            </>
          )}
          tint={(k) => tintFor(k + 3)}
          label={(k) => `${moments[story[k]].date}: ${moments[story[k]].title}. Open photo.`}
          onSelect={(k) => setOpen(story[k])}
          renderTile={(k, w) => photo(moments[story[k]], `(max-width: 767px) 50vw, ${Math.ceil(w * 1.3)}px`, true)}
        />
      </section>

      {open !== null && <Lightbox moments={moments} index={open} onChange={setOpen} onClose={() => setOpen(null)} />}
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

// Indices 0..n-1 in a random-looking order that only depends on seed (Fisher-Yates with mulberry32)
function shuffled(n: number, seed: number) {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
