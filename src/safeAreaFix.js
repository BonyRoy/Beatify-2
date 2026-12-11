import { notifyHeaderStackChanged } from "./hooks/useAppContentOffset";

/** Opened from iPhone/Android home-screen shortcut (installed PWA). */
export function isStandaloneApp() {
  return (
    navigator.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches
  );
}

function measureEnvSafeTop() {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;left:-9999px;top:0;padding-top:env(safe-area-inset-top);visibility:hidden";
  document.documentElement.appendChild(probe);
  const inset = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  document.documentElement.removeChild(probe);
  return inset;
}

/**
 * Use the *layout* viewport height (clientHeight), not visualViewport.
 * visualViewport is shorter on iPhone Safari and leaves a dead band under the UI.
 */
export function applyAppViewportHeight() {
  const root = document.documentElement;
  const layoutH = root.clientHeight || window.innerHeight || 0;
  const innerH = window.innerHeight || 0;
  // Prefer the larger value so the shell always covers what Safari paints
  const h = Math.max(layoutH, innerH);
  if (h > 0) {
    root.style.setProperty("--app-height", `${h}px`);
  }
}

/**
 * Browser tab: no extra top inset (fixes empty white band in mobile Safari preview).
 * Home-screen shortcut: respect notch / status bar via CSS env() or a small JS fallback.
 */
export function applyIosSafeAreaTopFallback() {
  const root = document.documentElement;
  const standalone = isStandaloneApp();

  if (standalone) {
    document.body.classList.add("app-standalone");
    const envInset = measureEnvSafeTop();
    if (envInset >= 20) {
      root.style.removeProperty("--navbar-safe-top");
    } else if (/iPhone|iPod/i.test(navigator.userAgent)) {
      root.style.setProperty("--navbar-safe-top", "47px");
    } else {
      root.style.removeProperty("--navbar-safe-top");
    }
  } else {
    document.body.classList.remove("app-standalone");
    root.style.setProperty("--navbar-safe-top", "0px");
  }

  applyAppViewportHeight();
  notifyHeaderStackChanged();
}

export default function initIosSafeAreaTopFallback() {
  applyIosSafeAreaTopFallback();

  const refresh = () => {
    applyAppViewportHeight();
    notifyHeaderStackChanged();
  };

  window.addEventListener("resize", () => {
    applyIosSafeAreaTopFallback();
  });
  window.addEventListener("orientationchange", () => {
    window.setTimeout(applyIosSafeAreaTopFallback, 50);
    window.setTimeout(applyIosSafeAreaTopFallback, 300);
  });

  // Keep height in sync when Safari URL bar shows/hides
  window.addEventListener("scroll", refresh, { passive: true });
  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener("resize", refresh);
  }
}
