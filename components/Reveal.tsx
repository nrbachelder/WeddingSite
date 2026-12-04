"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Fades its children in (and up, unless `still`) the first time they scroll into view */
export default function Reveal({ children, className = "", still = false }: { children: ReactNode; className?: string; still?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el.current!);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={el} className={`reveal ${still ? "reveal-still" : ""} ${shown ? "is-shown" : ""} ${className}`}>
      {children}
    </div>
  );
}
