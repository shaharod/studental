"use client";
/**
 * Offline (O1): knows whether the app is online, for the "Offline, last updated 10:32" bar and for
 * the screens (useConnection: what needs the server is greyed out while offline).
 * Owner: offline-engine. Contract: docs/offline-contract.md.
 *
 * Offline = the browser says so, or the server doesn't answer a tiny check (PWA_PATHS.ping) within
 * serverTimeoutMs, or a screen's withOfflineCopy couldn't reach it. While offline it checks again
 * every recheckSec (and when the browser says it's back, or the app comes back to the front).
 * Back online: the screen reloads fresh data (router.refresh) and the bar goes away.
 *
 * Also, once per app start while online: asks the service worker to save the main pages, fills
 * the saved data (warmOfflineData), then has every patient's and course's page saved too. When the service worker sees the session is over, the saved
 * data is wiped.
 */
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { APP_ROUTES } from "@/lib/app-routes";
import { configureOfflineCopy, SERVER_EVENT, type ServerEventDetail } from "@/lib/offline/copy";
import type { ConnectionState, OfflineSettings } from "@/lib/offline/types";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { PWA_PATHS } from "@/lib/pwa/paths";
import { SW_MESSAGES } from "@/lib/pwa/service-worker";
import { warmOfflineData } from "./warm-data";

const always: ConnectionState = { online: true, lastUpdated: null, reportCopy: () => {} };
const Ctx = createContext<ConnectionState>(always);

/** The pages saved ahead of time (warm-up). Each patient's or course's page is saved once opened. */
const WARM_PAGES = [APP_ROUTES.home, APP_ROUTES.calendar, APP_ROUTES.patients, APP_ROUTES.courses, APP_ROUTES.inbox];

/** Warm-up runs once per app start (a full page load starts the app again). */
let warmedFor: string | null = null;

/**
 * Wraps the app's pages (in the (app) layout). renderedAt = when the server made this page (ms):
 * a page shown from the saved copy has the old time, so the bar shows when it was saved.
 * settings = offlineSettings() from src/server/offline/settings.ts (passed on to warmOfflineData).
 */
export function ConnectionProvider({ children, renderedAt, userId, settings }: { children: ReactNode; renderedAt: number; userId: string; settings: OfflineSettings }) {
  const { serverTimeoutMs, recheckSec, localDbName, pageCachePrefix } = settings;
  // Set before the screens' first loads (their effects run before this component's).
  configureOfflineCopy({ serverTimeoutMs, localDbName, pageCachePrefix });

  const router = useRouter();
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const onlineRef = useRef(true);
  // When what's on screen came from the server, and the saved copies the screens reported.
  const [base, setBase] = useState(renderedAt);
  const [copies, setCopies] = useState<number[]>([]);

  // A new server render (e.g. after router.refresh) is fresh from that time.
  const [seenRender, setSeenRender] = useState(renderedAt);
  if (seenRender !== renderedAt) {
    setSeenRender(renderedAt);
    setBase(renderedAt);
  }
  // Another page: its own copies. Opened while online = fresh now (offline, a page opens from
  // the saved copy with a full load, which brings its own renderedAt).
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setCopies([]);
    if (online) setBase(() => Date.now());
  }

  const goOffline = useCallback(() => {
    if (!onlineRef.current) return;
    onlineRef.current = false;
    setOnline(false);
  }, []);
  const goOnline = useCallback(() => {
    if (onlineRef.current) return;
    onlineRef.current = true;
    setOnline(true);
    setCopies([]);
    router.refresh(); // fresh data for the screen
  }, [router]);

  /** Does the server answer (within serverTimeoutMs)? */
  const check = useCallback(async (): Promise<boolean> => {
    if (!navigator.onLine) return false;
    try {
      const r = await fetch(PWA_PATHS.ping, { cache: "no-store", signal: AbortSignal.timeout(serverTimeoutMs) });
      return r.ok;
    } catch {
      return false;
    }
  }, [serverTimeoutMs]);

  const recheck = useCallback(async () => {
    if (await check()) goOnline();
    else goOffline();
  }, [check, goOnline, goOffline]);

  // First check, warm-up, and the browser's own signals.
  useEffect(() => {
    let cancelled = false;
    void check().then((ok) => {
      if (cancelled) return;
      if (!ok) return goOffline();
      goOnline();
      // The server answers but this page is old: the service worker showed the saved copy
      // (the server was slow when the page opened). Get fresh data.
      if (Date.now() - renderedAt > serverTimeoutMs) router.refresh();
      if (warmedFor === userId) return;
      warmedFor = userId;
      warm(userId, settings, window.location.pathname);
    });
    const onOffline = () => goOffline();
    const onOnline = () => void recheck();
    const onVisible = () => {
      if (document.visibilityState === "visible") void recheck();
      // Going to the background (phone app closed or switched): save this page as it is now,
      // so a change made just before is in the copy.
      else if (onlineRef.current) askToSave([window.location.pathname + window.location.search]);
    };
    const onServer = (e: Event) => ((e as CustomEvent<ServerEventDetail>).detail.ok ? goOnline() : goOffline());
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(SERVER_EVENT, onServer);
    return () => {
      cancelled = true;
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(SERVER_EVENT, onServer);
    };
    // settings: a new object on every server refresh; the warm-up reads it once. renderedAt: only
    // the first page of this app start matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, check, recheck, goOnline, goOffline]);


  // While offline: check again every recheckSec.
  useEffect(() => {
    if (online) return;
    const timer = setInterval(() => void recheck(), recheckSec * 1000);
    return () => clearInterval(timer);
  }, [online, recheck, recheckSec]);

  // While online, keep this page's saved copy up to date: after opening it with a tab (the app
  // fetches only its data then, which the service worker doesn't save) and after it was redrawn
  // with new data (a change, router.refresh). The first page of an app start was saved by opening it.
  const firstShow = useRef(true);
  useEffect(() => {
    if (firstShow.current) {
      firstShow.current = false;
      return;
    }
    if (onlineRef.current) askToSave([window.location.pathname + window.location.search]);
  }, [pathname, renderedAt]);

  // The service worker saw the session is over: let go of (and delete) the saved data.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => e.data?.type === SW_MESSAGES.wiped && void wipeOfflineData();
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  const reportCopy = useCallback((savedAt: number) => setCopies((c) => (c.includes(savedAt) ? c : [...c, savedAt])), []);
  const value = useMemo<ConnectionState>(
    () => ({ online, lastUpdated: online ? null : Math.min(base, ...copies), reportCopy }),
    [online, base, copies, reportCopy],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Any client component: { online, lastUpdated, reportCopy }. Outside the provider: always online. */
export function useConnection(): ConnectionState {
  return useContext(Ctx);
}

/** Save the main pages (service worker) and the screens' data, quietly. */
function warm(userId: string, settings: OfflineSettings, here: string) {
  askToSave(WARM_PAGES.filter((p) => p !== here)); // this page was just saved by opening it
  // Then every patient's and course's page (the service worker saves them one at a time, after
  // the main pages).
  void (async () => {
    try {
      const paths = await warmOfflineData(userId, settings);
      askToSave((paths ?? []).filter((p) => p !== here));
    } catch {
      // quiet: those pages are saved when opened
    }
  })();
}

/** Ask the service worker (if it runs: production builds only) to save these app pages now. */
function askToSave(urls: string[]) {
  if (!("serviceWorker" in navigator) || urls.length === 0) return;
  void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: SW_MESSAGES.warm, urls })).catch(() => {});
}
