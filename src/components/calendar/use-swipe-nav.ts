"use client";
/**
 * Swipe sideways to move between weeks (or days), with a finger or a touchpad.
 *
 *  - The calendar follows the finger while it moves.
 *  - Let go after swiping far enough (or quickly enough): it slides out, the dates change,
 *    and the new dates slide in from the other side. Not far enough: it springs back.
 *  - Touchpad (two-finger sideways scroll): the same. The browser's own "back" swipe is blocked
 *    over the calendar. Up/down scrolling is left alone.
 *  - Phone: only a quick swipe counts. Holding first (longPressMs) is FullCalendar's drag.
 *    Touches starting at the very edge of the screen are left to the phone (its "back" gesture).
 *
 * `slide(step)` plays the same slide for the ‹ › buttons.
 * `swiped()` says whether the latest touch was a swipe. Blocking the page's scrolling hides the
 * swipe from FullCalendar, so it would take a swipe that ends in the same time slot for a tap;
 * the calendar asks `swiped()` and ignores that tap.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type Options = {
  /** Change the dates: +1 = later, -1 = earlier. */
  onStep: (step: 1 | -1) => void;
  minPx: number;
  animMs: number;
  longPressMs: number;
  wheelQuietMs: number;
  /** Right-to-left layout: swiping right means later. */
  rtl: boolean;
};

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const EDGE_PX = 24; // the phone's own edge gestures
const DECIDE_PX = 10; // movement before deciding sideways vs up/down
const FLICK_PX_PER_MS = 0.5; // a quick flick counts even if short

export function useSwipeNav(ref: RefObject<HTMLElement | null>, ready: boolean, options: Options) {
  // The latest options, for the event listeners (attached once).
  const opts = useRef(options);
  useLayoutEffect(() => {
    opts.current = options;
  });
  const offset = useRef(0); // how far the calendar is moved now (px)
  const busy = useRef(false); // a slide is playing
  const swipedRef = useRef(false); // the latest touch was a sideways swipe

  /** Moves the calendar to `x` (px) and `opacity`, animated over `ms` (0 = at once). */
  const moveTo = useCallback(async (x: number, opacity: number, ms: number) => {
    const el = ref.current;
    if (!el) return;
    offset.current = x;
    if (ms > 0) {
      const anim = el.animate([{ transform: `translateX(${x}px)`, opacity }], { duration: ms, easing: EASE, fill: "forwards" });
      await anim.finished.catch(() => {});
      // Keep the end position, unless the calendar left the page meanwhile (another screen):
      // the browser refuses to keep styles on an element that isn't shown.
      try {
        anim.commitStyles();
      } catch {
        // nothing to keep
      }
      anim.cancel();
    }
    el.style.transform = x === 0 ? "" : `translateX(${x}px)`;
    el.style.opacity = opacity === 1 ? "" : String(opacity);
  }, [ref]);

  /** Slide out (towards `step`), change the dates, slide the new dates in. */
  const slide = useCallback(async (step: 1 | -1) => {
    const el = ref.current;
    if (!el || busy.current) return;
    busy.current = true;
    const { animMs, rtl, onStep } = opts.current;
    const towards = (rtl ? 1 : -1) * step; // later = content moves left (right in RTL)
    const width = el.offsetWidth;
    try {
      await moveTo(towards * width * 0.6, 0, animMs * 0.6);
      onStep(step);
      await moveTo(-towards * width * 0.3, 0, 0);
      await new Promise((r) => requestAnimationFrame(r)); // let the new dates draw first
      await moveTo(0, 1, animMs);
    } finally {
      busy.current = false; // never leave swiping locked, whatever happened
    }
  }, [ref, moveTo]);

  /** The finger / touchpad let go after moving `dx`: change the dates, or spring back. */
  const release = useCallback((dx: number, msTaken: number) => {
    const { minPx, animMs, rtl } = opts.current;
    const far = Math.abs(dx) >= minPx || Math.abs(dx) / Math.max(1, msTaken) >= FLICK_PX_PER_MS;
    if (!far || Math.abs(dx) < DECIDE_PX) return void moveTo(0, 1, animMs * 0.6);
    const later = rtl ? dx > 0 : dx < 0;
    slide(later ? 1 : -1);
  }, [moveTo, slide]);

  useEffect(() => {
    const el = ref.current;
    if (!ready || !el) return;
    const width = () => el.offsetWidth;
    const follow = (dx: number) => {
      const x = Math.max(-width(), Math.min(width(), dx));
      offset.current = x;
      el.style.transform = `translateX(${x}px)`;
      el.style.opacity = String(1 - Math.min(0.5, Math.abs(x) / width()));
    };

    // ---- Finger ----
    let touch: { x: number; y: number; t: number; mode: "deciding" | "sideways" | "ignore" } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      swipedRef.current = false;
      const t = e.touches[0];
      touch =
        !busy.current && e.touches.length === 1 && t.clientX > EDGE_PX && t.clientX < window.innerWidth - EDGE_PX
          ? { x: t.clientX, y: t.clientY, t: e.timeStamp, mode: "deciding" }
          : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!touch || touch.mode === "ignore") return;
      const t = e.touches[0];
      const dx = t.clientX - touch.x;
      const dy = t.clientY - touch.y;
      if (touch.mode === "deciding") {
        if (Math.abs(dx) < DECIDE_PX && Math.abs(dy) < DECIDE_PX) return;
        const quick = e.timeStamp - touch.t < opts.current.longPressMs;
        touch.mode = quick && Math.abs(dx) > Math.abs(dy) * 1.5 ? "sideways" : "ignore";
        if (touch.mode === "ignore") return;
        swipedRef.current = true;
      }
      e.preventDefault(); // sideways: no page scrolling meanwhile
      follow(dx);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (touch?.mode === "sideways") release(e.changedTouches[0].clientX - touch.x, e.timeStamp - touch.t);
      touch = null;
    };

    // ---- Touchpad ----
    let wheel: { dx: number; t: number; done: boolean } | null = null;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!wheel && !sideways) return; // up/down scrolling: the page's
      e.preventDefault(); // also stops the browser's "back" swipe
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        if (wheel && !wheel.done) release(wheel.dx, Infinity); // ended short: spring back (or change, if far)
        wheel = null;
      }, opts.current.wheelQuietMs);
      if (busy.current) return;
      wheel ??= { dx: 0, t: e.timeStamp, done: false };
      if (wheel.done) return; // the rest of this swipe's momentum
      wheel.dx -= e.deltaX; // fingers move left -> deltaX > 0 -> content moves left
      if (Math.abs(wheel.dx) >= opts.current.minPx * 1.5) {
        wheel.done = true;
        release(wheel.dx, Infinity);
      } else {
        follow(wheel.dx);
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(quiet);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("wheel", onWheel);
    };
  }, [ref, ready, release]);

  const swiped = useCallback(() => swipedRef.current, []);
  return { slide, swiped };
}
