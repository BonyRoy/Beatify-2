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
 * iPhone Safari: 100dvh / inset:0 often leave a dead band under the URL bar
 * or home indicator. Pin the app shell to the live visualViewport size.
 */
export function applyAppViewportHeight() {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const height = Math.round(vv?.height || window.innerHeight || 0);
  const offsetTop = Math.round(vv?.offsetTop || 0);
  if (height > 0) {
    root.style.setProperty("--app-height", `${height}px`);
  }
  root.style.setProperty("--app-offset-top", `${offsetTop}px`);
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

  const onResize = () => {
    applyAppViewportHeight();
    applyIosSafeAreaTopFallback();
  };

  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", () => {
    // iOS reports stale heights until after the rotation settles
    window.setTimeout(onResize, 50);
    window.setTimeout(onResize, 250);
  });

  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener("resize", applyAppViewportHeight);
    vv.addEventListener("scroll", applyAppViewportHeight);
  }
}
