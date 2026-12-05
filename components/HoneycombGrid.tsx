"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { hapticTick } from "@/lib/haptics";
import { buildLayout, introLayout, mobileIntroLayout, windingLayout } from "@/lib/honeycomb";

// Desktop: scroll distance that advances the zoom by one tile while the grid is pinned
const SCROLL_PER_TILE = 70;

/*
  How a tile reacts to the zoomed tile, by center distance in units of d (the distance between
  touching neighbors). Tiles touch along the line between centers when inradius sum == distance,
  and a hex's inradius is d/2 at scale 1. So with zoom Z, ring 1 needs (Z + s1) / 2 <= push1:
  1.35 + 0.78 = 2.13 <= 2.16. Outer rings shrink and move less, so they keep clear of ring 1.
*/
function fisheye(dist: number) {
  if (dist < 1.3) return { s: 0.78, push: 1.08 };
  if (dist < 2.3) return { s: 0.9, push: 1.03 };
  return { s: 0.95, push: 1 };
}

const NONE: number[] = [];
// How long the photo web takes to unfold into the path (matches --m's transition in globals.css)
const MORPH_MS = 2000;
// Each photo moves during its own part of the unfold, starting between 0 and this share of the way
// in (see --s0); it then takes the rest, 1 - MORPH_STAGGER, to arrive (globals.css)
const MORPH_STAGGER = 0.6;

// Intro reading order: the first `top` featured photos, then every other photo in index order
function introSequence(count: number, featured: number[], top: number) {
  const lead = featured.slice(0, top);
  const skip = new Set(lead);
  return [...lead, ...Array.from({ length: count }, (_, i) => i).filter((i) => !skip.has(i))];
}

type Props = {
  count: number;
  /** Preferred desktop hex width in px */
  target: number;
  /** Sprinkle decorative color tiles evenly through the grid */
  withFillers?: boolean;
  /** Fixed cluster shape instead of a wrapping grid, e.g. [1, 2, 1] */
  columns?: number[];
  /**
    Our Story photos: a path down the page (a zigzag on phones, rows winding back and forth on
    desktop), each photo with an outline caption box. With `overview`, it starts as every photo
    packed into one compact honeycomb (the web), which unfolds into the path as the page scrolls
    into it, and folds back up when scrolled back above it.
  */
  timeline?: boolean;
  overview?: boolean;
  /**
    Overview: photos (by index, best first) that lead the honeycomb, filling its top row on
    desktop and top two rows on phones; the rest follow in index order
  */
  featured?: number[];
  /** Path: scroll so photo i is the zoomed one; a new key repeats the jump */
  jump?: { i: number; key: number } | null;
  /** Caption shown in the zoomed photo's caption box */
  renderCaption?: (i: number) => ReactNode;
  className?: string;
  tint: (i: number) => string;
  label?: (i: number) => string;
  renderTile: (i: number, w: number) => ReactNode;
  /** Makes tiles buttons; otherwise a tap just zooms the tile */
  onSelect?: (i: number) => void;
  /** Zoom one tile at a time as the page scrolls; when false, tiles only zoom on hover/focus */
  zoomOnScroll?: boolean;
};

/*
  One tile is zoomed at a time, like hover:
  - Desktop: the grid pins in the middle of the screen and scrolling steps through tiles in order.
    The timeline isn't pinned: the row crossing the middle of the screen is stepped through along
    the path as it scrolls past.
  - Mobile: the tile nearest the middle of the screen is zoomed.
  A haptic tick plays each time the zoomed tile changes. Hover/tap still zooms a tile directly.
  With zoomOnScroll={false} none of that happens and only hover/focus zooms.
*/
export default function HoneycombGrid({
  count,
  target,
  withFillers = false,
  columns,
  timeline = false,
  overview = false,
  featured = NONE,
  jump = null,
  renderCaption,
  className = "",
  tint,
  label,
  renderTile,
  onSelect,
  zoomOnScroll = true,
}: Props) {
  const outer = useRef<HTMLDivElement>(null);
  // top: where the grid starts on the page, so the desktop intro fits the first screen
  const [size, setSize] = useState({ width: 0, vh: 900, top: 0 });
  const [mobile, setMobile] = useState(false);
  const [focused, setFocused] = useState<number | null>(zoomOnScroll ? 0 : null);
  const [hovered, setHovered] = useState<number | null>(null);
  // Filler colors are shuffled per visit; picked after mount so server and client HTML match
  const [seed, setSeed] = useState(0);
  const band = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => {
      // A resize can still be queued when the grid unmounts (e.g. switching tabs)
      const el = outer.current;
      if (!el) return;
      setMobile(mq.matches);
      const width = el.clientWidth;
      const vh = window.innerHeight;
      const top = el.getBoundingClientRect().top + window.scrollY;
      setSize((s) => (s.width === width && s.vh === vh && s.top === top ? s : { width, vh, top }));
    };
    update();
    setSeed(Math.floor(Math.random() * 2 ** 31));
    const ro = new ResizeObserver(update);
    ro.observe(outer.current!);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const morph = timeline && overview;
  const path = useMemo(() => windingLayout(count, size.width || 1200, size.vh), [count, size.width, size.vh]);
  const { cells, w, height } = useMemo(
    () => (timeline ? path : buildLayout(count, size.width || 1200, size.vh - 140, target, withFillers, columns, seed)),
    [timeline, path, count, size, target, withFillers, columns, seed],
  );
  const pinned = zoomOnScroll && !timeline;
  // Phones: slot of each photo in the intro honeycomb (featured block first)
  const mobileIntro = useMemo(() => {
    const g = mobileIntroLayout(count, featured.length);
    const slotOf: number[] = [];
    introSequence(count, featured, g.top).forEach((i, s) => (slotOf[i] = s));
    return { ...g, slotOf };
  }, [count, featured]);

  /*
    Web -> path. Tiles always sit at their path spots; each also gets the offset (--dx/--dy, center
    to center) and size ratio (--k) of its spot in the web, and --m on the band (1 = web, 0 = path)
    blends between the two with transforms only. Once the grid's top scrolls up past 25% of the
    screen, --m animates to 0 on its own over MORPH_MS (a CSS transition), and back to 1 once it's
    below 40% again (the gap keeps it from flickering). The grid keeps the path's height
    throughout, so the page never changes length under the reader.
  */
  const webSpots = useMemo(() => {
    if (!morph || !size.width) return null;
    // far: the photo's path spot is below the screen when the unfold ends (the path's top is then
    // 25% down), so instead of travelling there it fades out in place in the web
    const spots: { dx: number; dy: number; k: number; far: boolean }[] = [];
    const seen = size.vh * 0.75;
    if (mobile) {
      // Phones (see globals.css): path photos are 44vw wide, zigzagging left/right; the web packs
      // mobileIntro.wide hexes across the band
      const B = size.width;
      const pw = 0.44 * window.innerWidth;
      const ph = pw / 0.866;
      const iw = B / mobileIntro.wide;
      const ih = iw / 0.866;
      for (let i = 0; i < count; i++) {
        const spot = mobileIntro.photos[mobileIntro.slotOf[i]];
        const px = (i % 2) * (B - pw) + pw / 2;
        const py = i * 0.75 * ph + ph / 2;
        spots[i] = { dx: spot.ix * iw + iw / 2 - px, dy: spot.iy * 0.75 * ih + ih / 2 - py, k: iw / pw, far: py > seen };
      }
    } else {
      // Desktop: the web fits the screen below where it starts unfolding (25% down)
      const g = introLayout(count, size.width, Math.max(300, size.vh * 0.75 - 24), featured.length);
      const order = introSequence(count, featured, g.top);
      const ph = path.w * 0.866;
      g.cells.forEach((c, s) => {
        const i = order[s];
        const p = path.cells[i];
        const py = p.y + ph / 2;
        spots[i] = { dx: c.x + g.w / 2 - (p.x + path.w / 2), dy: c.y + (g.w * 0.866) / 2 - py, k: g.w / path.w, far: py > seen };
      });
    }
    return spots;
  }, [morph, mobile, size, count, featured, mobileIntro, path]);
  const [web, setWeb] = useState(morph);
  useEffect(() => {
    if (!morph) return;
    const check = () => {
      const top = outer.current?.getBoundingClientRect().top;
      if (top === undefined) return;
      const vh = window.innerHeight;
      setWeb((w) => (w ? top >= vh * 0.25 : top > vh * 0.4));
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [morph]);
  // True until the photos have fully reached the path: no zoom, captions, or hover meanwhile
  const [intro, setIntro] = useState(morph);
  useEffect(() => {
    if (web) {
      setIntro(true);
      return;
    }
    const t = setTimeout(() => setIntro(false), MORPH_MS);
    return () => clearTimeout(t);
  }, [web]);

  /*
    Desktop path: which photo is zoomed follows how far the page has scrolled through the path,
    from when its top nears the top of the screen (start) to the bottom of the page (end).
    A scan line sweeps the path top to bottom over that range; each row is stepped through in
    path order as the line crosses it. The line runs a quarter row ahead (eased in at the start)
    so a row's last photo is reached before it scrolls off.
  */
  const scrollRange = () => {
    const bandTop = outer.current!.getBoundingClientRect().top + window.scrollY;
    const start = Math.max(0, bandTop - window.innerHeight * 0.35);
    const end = Math.max(start + 1, document.documentElement.scrollHeight - window.innerHeight);
    return { start, end };
  };

  // Scroll so photo i is the zoomed one, using the same geometry the scroll handler uses
  useEffect(() => {
    if (!jump || !band.current || intro) return;
    const { i } = jump;
    let top: number;
    if (mobile) {
      // Phones zoom the photo nearest the middle of the screen: center photo i's zigzag spot
      const w = 0.44 * window.innerWidth; // phones: --w is 44vw (globals.css)
      const h = w / 0.866;
      const bandTop = band.current.getBoundingClientRect().top + window.scrollY;
      top = bandTop + i * 0.75 * h + h / 2 - window.innerHeight / 2;
    } else {
      // Desktop: invert the scan line to land in the middle of photo i's step
      const row = Math.floor(i / path.perRow);
      const inRow = Math.min(path.perRow, count - row * path.perRow);
      const scan = (row + ((i % path.perRow) + 0.5) / inRow) * path.pitch;
      const line = scan >= path.pitch / 2 ? scan - path.pitch / 4 : scan / 2;
      const { start, end } = scrollRange();
      top = start + (line / path.height) * (end - start);
    }
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new jump request scrolls
  }, [jump]);

  // Tiles take 750ms to glide to new spots (e.g. after a resize), and offset* reads their
  // in-between spots, so the zoom is laid out again once they arrive
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setSettled((n) => n + 1), 800);
    return () => clearTimeout(t);
  }, [intro]);
  const span = mobile || !pinned ? 0 : SCROLL_PER_TILE * (count - 1);
  const stickTop = Math.max(16, (size.vh - height) / 2);

  useEffect(() => {
    if (!zoomOnScroll) return;
    let frame = 0;
    let prev: number | null = -1;
    const measure = () => {
      frame = 0;
      // How far the pinned grid has been scrolled through
      const progress = span > 0 ? Math.min(1, Math.max(0, (stickTop - outer.current!.getBoundingClientRect().top) / span)) : 0;
      let next: number | null = 0;
      if (intro) {
        // Nothing is zoomed while the web is showing
        next = null;
      } else if (mobile) {
        const mid = window.innerHeight / 2;
        let best = Infinity;
        outer.current?.querySelectorAll<HTMLElement>("[data-i]").forEach((el) => {
          const r = el.getBoundingClientRect();
          const d = Math.abs(r.top + r.height / 2 - mid);
          if (d < best) {
            best = d;
            next = Number(el.dataset.i);
          }
        });
      } else if (timeline) {
        // See scrollRange: the scan line's place in the path
        const { start, end } = scrollRange();
        const line = Math.min(1, Math.max(0, (window.scrollY - start) / (end - start))) * height;
        const scan = (line + Math.min(line, path.pitch / 4)) / path.pitch;
        const rows = Math.ceil(count / path.perRow);
        const row = Math.min(rows - 1, Math.max(0, Math.floor(scan)));
        const frac = Math.min(0.999, Math.max(0, scan - row));
        const inRow = Math.min(path.perRow, count - row * path.perRow);
        next = row * path.perRow + Math.floor(frac * inRow);
      } else if (span > 0) {
        next = Math.min(count - 1, Math.floor(progress * count));
      }
      if (next !== prev) {
        // No tick on first paint, only when scrolling moves the zoom
        if (prev !== -1 && next !== null) hapticTick();
        prev = next;
        setFocused(next);
        setHovered(null);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    // Re-measure once tiles have reached their spots
    const settle = setTimeout(measure, 750);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener("scroll", onScroll);
    };
  }, [zoomOnScroll, mobile, timeline, span, stickTop, count, height, intro, path.pitch, path.perRow]);

  const active = intro ? null : (hovered ?? focused);
  const Tile = (onSelect ? "button" : "div") as "button";

  // Grow the active tile and shrink/push the rest away from it. Uses offset* geometry, which
  // ignores transforms, so it works for every layout (desktop grid, timeline, Info cluster).
  useLayoutEffect(() => {
    // Skip tiles hidden at this screen size
    const all = [...(band.current?.querySelectorAll<HTMLElement>(".slot, .mcap") ?? [])];
    all.forEach((el) => ["--tx", "--ty", "--s"].forEach((p) => el.style.removeProperty(p)));
    const visible = all.filter((el) => el.offsetParent !== null);
    // Caption boxes never resize; they only follow their photo's push so they stay with it
    // (phones: vertically only, since each label keeps to its column beside the photo)
    const slots = visible.filter((el) => el.classList.contains("slot"));
    const labels = visible.filter((el) => el.classList.contains("mcap"));
    const pushed = new Map<string, { tx: string; ty: string }>();
    const center = (el: HTMLElement) => [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2];
    const target = active === null ? null : band.current?.querySelector<HTMLElement>(`.slot[data-i="${active}"]`);
    if (!target) return;
    const zoom = Number(getComputedStyle(band.current!).getPropertyValue("--zoom")) || 1.35;
    const [x0, y0] = center(target);
    const d = Math.min(target.offsetWidth, target.offsetHeight);
    // Keep the grown tile on screen. Mobile tiles sit against the screen edge, so they stay inside
    // the grid; desktop tiles may grow into the page padding but not past the window edge.
    const half = (target.offsetWidth * zoom) / 2;
    const rect = band.current!.getBoundingClientRect();
    const minX = mobile ? 0 : 4 - rect.left;
    const maxX = mobile ? rect.width : window.innerWidth - 4 - rect.left;
    const shift = Math.max(0, minX - (x0 - half)) - Math.max(0, x0 + half - maxX);
    const ax = x0 + shift;
    const ay = y0;
    slots.forEach((el) => {
      if (el === target) {
        el.style.setProperty("--tx", `${shift}px`);
        el.style.setProperty("--ty", "0px");
        pushed.set(el.dataset.i!, { tx: `${shift}px`, ty: "0px" });
        el.style.setProperty("--s", String(zoom));
        return;
      }
      const [x, y] = center(el);
      const dist = Math.hypot(x - ax, y - ay) || 1;
      const { s, push } = fisheye(dist / d);
      // Near tiles also get a hard minimum distance, in case the edge shift moved the zoomed tile toward them
      const clear = dist / d < 1.3 ? ((zoom + s) / 2 + 0.02) * d : 0;
      const k = Math.max(dist * push, clear) / dist - 1;
      el.style.setProperty("--tx", `${(x - ax) * k}px`);
      el.style.setProperty("--ty", `${(y - ay) * k}px`);
      if (el.dataset.i !== undefined) pushed.set(el.dataset.i, { tx: `${(x - ax) * k}px`, ty: `${(y - ay) * k}px` });
      el.style.setProperty("--s", String(s));
    });
    labels.forEach((el) => {
      const p = pushed.get(el.dataset.cap ?? "");
      if (!p) return;
      el.style.setProperty("--ty", p.ty);
      if (!mobile) el.style.setProperty("--tx", p.tx);
    });
  }, [active, cells, mobile, size, settled]);

  return (
    <div
      ref={outer}
      className="relative"
      style={{ height: mobile ? undefined : height + span }}
    >
      <div
        className={pinned ? "md:sticky" : ""}
        style={{ top: stickTop }}
      >
        <div
          ref={band}
          className={`band ${timeline ? "band-timeline" : ""} ${intro ? "band-intro" : ""} ${morph && web ? "is-web" : ""} ${className}`}
          data-active={active !== null ? "" : undefined}
          style={
            {
              "--w": `${w}px`,
              "--band-h": `${height}px`,
              "--n": count,
              visibility: size.width ? "visible" : "hidden",
            } as CSSProperties
          }
          onMouseLeave={() => setHovered(null)}
        >
          {cells.map((cell) => {
            const pos = { "--x": `${cell.x}px`, "--y": `${cell.y}px` };
            if (cell.kind === "filler") {
              return (
                <div key={`f-${cell.k}`} aria-hidden className="slot filler" style={{ ...pos, background: cell.tint } as CSSProperties} />
              );
            }

            const { i } = cell;
            const vars = {
              ...pos,
              "--i": i,
              "--odd": i % 2,
              "--mx": cell.mx,
              "--my": cell.my,
              "--dx": webSpots ? `${webSpots[i].dx}px` : undefined,
              "--dy": webSpots ? `${webSpots[i].dy}px` : undefined,
              "--k": webSpots?.[i].k,
              // When this photo starts leaving the web (share of the unfold): the end of the path
              // first, the top of the path last, so the web melts away and the first rows settle
              "--s0": webSpots ? (MORPH_STAGGER * (1 - i / Math.max(1, count - 1))).toFixed(3) : undefined,
              "--tile": tint(i),
              "--ring": "#ffffff",
            } as CSSProperties;
            const isActive = active === i ? "is-active" : "";
            // Captions stay open once the scroll has reached their photo, and close again above it
            const isShown = timeline && !intro && focused !== null && i <= focused ? "is-shown" : "";
            return (
              <div key={i} className="contents">
                <Tile
                  data-i={i}
                  type={onSelect ? "button" : undefined}
                  tabIndex={onSelect ? undefined : 0}
                  aria-label={onSelect ? label?.(i) : undefined}
                  className={`slot hex ${isActive} ${webSpots?.[i].far ? "far" : ""}`}
                  style={vars}
                  onMouseMove={() => hovered !== i && setHovered(i)}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(null)}
                  onClick={() => {
                    if (onSelect) onSelect(i);
                    else setHovered(i);
                  }}
                >
                  {renderTile(i, path.w)}
                </Tile>
                {timeline && renderCaption && (
                  <div
                    data-cap={i}
                    aria-hidden
                    className={`mcap ${i % 2 ? "lane-b" : "lane-a"} ${isActive} ${isShown}`}
                    style={{ ...pos, "--i": i, "--odd": i % 2, "--tint": "#ffffff" } as CSSProperties}
                    onClick={() => onSelect?.(i)}
                  >
                    {renderCaption(i)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
