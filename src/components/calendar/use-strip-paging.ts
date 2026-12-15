"use client";
/**
 * Sliding between weeks (or days) like Apple Calendar.
 *
 * The calendar draws three weeks side by side: the one before, the one shown, the one after. The
 * box around them scrolls sideways (the phone's and touchpad's own scrolling: it follows the
 * finger, keeps its momentum, and stops exactly on a week, see `.sd-strip` in globals.css).
 * While it slides you see the next week coming in, never a blank calendar.
 *
 * When it comes to rest on the week before or after, the dates move one week (`onStep`) and the
 * box jumps back to the middle, in the same moment: nothing visible changes, and the next week
 * is ready again on both sides. The ‹ › buttons slide the same way (their dates move first).
 *
 * `toMiddle()` puts the box on the middle week without sliding (after the dates or the screen
 * size changed).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type Options = {
  /** Move the dates: +1 = later, -1 = earlier. */
  onStep: (step: 1 | -1) => void;
  /** The width of one week (or day) on screen, in px. */
  pageWidth: () => number;
  /** No scroll events for this long (ms) = it has come to rest (browsers without `scrollend`). */
  quietMs: number;
  /** Right-to-left layout: later dates are to the left. */
  rtl: boolean;
};

export function useStripPaging(ref: RefObject<HTMLElement | null>, ready: boolean, options: Options) {
  // The latest options, for the listeners (attached once).
  const opts = useRef(options);
  useLayoutEffect(() => {
    opts.current = options;
  });
  const dir = () => (opts.current.rtl ? -1 : 1);
  /** A ‹ › slide is playing: it ends on the middle week, so it must not move the dates again. */
  const sliding = useRef(false);

  const toMiddle = useCallback(() => {
    const el = ref.current;
    if (el) el.scrollLeft = dir() * opts.current.pageWidth();
  }, [ref]);

  /** The ‹ › buttons: the dates move at once (so a tap right after already uses them), and the
   *  picture slides from the old week to the new one. */
  const go = useCallback(
    (step: 1 | -1) => {
      const el = ref.current;
      if (!el) return;
      const w = opts.current.pageWidth();
      sliding.current = true;
      opts.current.onStep(step);
      el.scrollLeft = dir() * (1 - step) * w; // the old week, where it now lies
      // Next frame: the jump above is drawn first, then it slides to the new week.
      requestAnimationFrame(() => el.scrollTo({ left: dir() * w, behavior: "smooth" }));
    },
    [ref],
  );

  useEffect(() => {
    const el = ref.current;
    if (!ready || !el) return;
    let touching = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;

    // At rest on the week before or after: move the dates there and go back to the middle.
    const settle = () => {
      clearTimeout(quiet);
      if (touching) return; // a finger still holds it: wait for it to let go
      const w = opts.current.pageWidth();
      if (w <= 0) return;
      const x = Math.abs(el.scrollLeft);
      const page = Math.round(x / w);
      if (Math.abs(x - page * w) > 2) return; // still moving
      if (page === 1) {
        sliding.current = false; // a ‹ › slide has arrived
        return;
      }
      if (sliding.current) return; // a ‹ › slide on its way to the middle
      opts.current.onStep(page > 1 ? 1 : -1);
      el.scrollLeft = dir() * w; // the dates just moved one week: the same picture, from the middle
    };

    const onScroll = () => {
      clearTimeout(quiet);
      quiet = setTimeout(settle, opts.current.quietMs);
    };
    const onTouchStart = () => (touching = true);
    const onTouchEnd = (e: TouchEvent) => {
      touching = e.touches.length > 0;
      if (!touching) onScroll(); // a slow drag that ends with no momentum still settles
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scrollend", settle);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      clearTimeout(quiet);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("scrollend", settle);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [ref, ready]);

  return { go, toMiddle };
}
