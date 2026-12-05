"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { introLayout, introSequence, mobileIntroLayout } from "@/lib/honeycomb";

/*
  Every Our Story photo packed into one still honeycomb (featured photos first): flat-top hexes as
  wide as the page on desktop, rows of small pointy-top hexes on phones. Nothing moves; tapping a photo opens its card.
*/
export default function PhotoWeb({
  count,
  featured,
  label,
  onSelect,
  renderTile,
}: {
  count: number;
  featured: number[];
  label: (i: number) => string;
  onSelect: (i: number) => void;
  renderTile: (i: number, w: number) => ReactNode;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, vh: 900, mobile: false });

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => {
      const el = outer.current;
      if (!el) return;
      const next = { width: el.clientWidth, vh: window.innerHeight, mobile: mq.matches };
      setSize((s) => (s.width === next.width && s.vh === next.vh && s.mobile === next.mobile ? s : next));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(outer.current!);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const layout = useMemo(() => {
    if (!size.width) return null;
    if (size.mobile) {
      const g = mobileIntroLayout(count, featured.length);
      const order = introSequence(count, featured, g.top);
      const w = size.width / g.wide;
      const h = w / 0.866;
      const tiles = g.photos.map((p, s) => ({ i: order[s], x: p.ix * w, y: p.iy * 0.75 * h }));
      return { tiles, w, h, height: (g.rows - 1) * 0.75 * h + h };
    }
    const g = introLayout(count, size.width, Math.max(300, size.vh * 0.75 - 24), featured.length);
    const order = introSequence(count, featured, g.top);
    const h = g.w * 0.866;
    const tiles = g.cells.map((c, s) => ({ i: order[s], x: c.x, y: c.y }));
    return { tiles, w: g.w, h, height: Math.max(...g.cells.map((c) => c.y)) + h };
  }, [size, count, featured]);

  return (
    <div ref={outer} className="photo-web" style={{ height: layout?.height ?? 0 }}>
      {layout?.tiles.map(({ i, x, y }) => (
        <button
          key={i}
          type="button"
          aria-label={label(i)}
          className="web-tile"
          style={{ left: x, top: y, width: layout.w, height: layout.h }}
          onClick={() => onSelect(i)}
        >
          {renderTile(i, layout.w)}
        </button>
      ))}
    </div>
  );
}
