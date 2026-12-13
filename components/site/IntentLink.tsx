"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ComponentProps } from "react";

// Hover must rest this long before prefetching, so sweeping the cursor down a
// long list (the item catalog) doesn't prefetch every row it crosses.
const HOVER_DELAY_MS = 100;

// <Link> that prefetches on intent (resting hover, focus, touch) instead of on
// entering the viewport: viewport prefetches were ~45% of CDN requests. Pattern
// from Next 16's prefetching guide; once active, Next's router cache dedupes repeats.
export default function IntentLink({
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onTouchStart,
  prefetch,
  ...props
}: ComponentProps<typeof Link>) {
  const [active, setActive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Link
      {...props}
      prefetch={active ? (prefetch ?? null) : false}
      onMouseEnter={(e) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setActive(true), HOVER_DELAY_MS);
        onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        clearTimeout(timer.current);
        onMouseLeave?.(e);
      }}
      onFocus={(e) => { setActive(true); onFocus?.(e); }}
      onTouchStart={(e) => { setActive(true); onTouchStart?.(e); }}
    />
  );
}
