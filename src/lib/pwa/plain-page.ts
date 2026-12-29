/**
 * The look of the two pages shown with no internet (src/app/pwa/offline, src/app/pwa/not-saved).
 * They are plain HTML that must work without the app's stylesheet, so the design colors they need are
 * repeated here. plain-page.test.ts checks that they equal the ones in src/app/globals.css.
 */
export const PLAIN_PAGE_COLORS = {
  light: { page: "#f2f2f7", surface: "#ffffff", ink: "#1d1d1f", "ink-2": "#6e6e73", accent: "#0071e3", "on-accent": "#ffffff" },
  dark: { page: "#000000", surface: "#1c1c1e", ink: "#f5f5f7", "ink-2": "#98989d", accent: "#0a84ff" },
} as const;

const vars = (colors: Record<string, string>) =>
  Object.entries(colors).map(([name, value]) => `--${name}: ${value};`).join(" ");

/** The <style> text both pages start with: grey page, white card, large title, blue capsule button. */
export const PLAIN_PAGE_CSS = `
  :root { color-scheme: light dark; ${vars(PLAIN_PAGE_COLORS.light)} }
  @media (prefers-color-scheme: dark) { :root { ${vars(PLAIN_PAGE_COLORS.dark)} } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; background: var(--page); color: var(--ink); line-height: 1.45;
         font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif; font-size: 1.0625rem; }
  h1 { margin: 0; white-space: nowrap; font-size: clamp(1rem, 5.6vw, 1.75rem); /* one line on any phone */ line-height: 1.2; font-weight: 700; letter-spacing: -0.02em; }
  p { margin: 0; color: var(--ink-2); }
  .card { background: var(--surface); border-radius: 1rem; padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
  .main-button { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 2.75rem; padding: 0 1.25rem;
                 border: 0; border-radius: 999px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 500;
                 text-decoration: none; cursor: pointer; }
`;
