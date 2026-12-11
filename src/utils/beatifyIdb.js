/**
 * Shared IndexedDB for Beatify — catalog JSON + image blobs.
 * Stale-while-revalidate: read cache first, refresh from network in background.
 */

const DB_NAME = "beatify_app_cache_v1";
const DB_VERSION = 1;
const KV_STORE = "kv";
const IMAGE_STORE = "images";

/** Soft TTL — still shown immediately; background refresh always runs when used via SWR helpers */
export const CATALOG_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
export const IMAGE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(KV_STORE)) {
          db.createObjectStore(KV_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(IMAGE_STORE)) {
          db.createObjectStore(IMAGE_STORE, { keyPath: "url" });
        }
      };
    }).catch(() => null);
  }
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("aborted"));
  });
}

/** @param {string} key */
export async function idbGetKv(key) {
  const db = await openDb();
  if (!db || !key) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(KV_STORE, "readonly");
      const req = tx.objectStore(KV_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * @param {string} key
 * @param {unknown} value
 */
export async function idbSetKv(key, value) {
  const db = await openDb();
  if (!db || !key) return;
  try {
    const tx = db.transaction(KV_STORE, "readwrite");
    tx.objectStore(KV_STORE).put({
      key,
      value,
      updatedAt: Date.now(),
    });
    await txDone(tx);
  } catch {
    // ignore quota / private mode
  }
}

/** @param {string} key */
export async function idbDeleteKv(key) {
  const db = await openDb();
  if (!db || !key) return;
  try {
    const tx = db.transaction(KV_STORE, "readwrite");
    tx.objectStore(KV_STORE).delete(key);
    await txDone(tx);
  } catch {
    // ignore
  }
}

/**
 * @param {string} url
 * @returns {Promise<{ blob: Blob, updatedAt: number } | null>}
 */
export async function idbGetImage(url) {
  const db = await openDb();
  if (!db || !url) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IMAGE_STORE, "readonly");
      const req = tx.objectStore(IMAGE_STORE).get(url);
      req.onsuccess = () => {
        const row = req.result;
        if (!row?.blob) resolve(null);
        else resolve({ blob: row.blob, updatedAt: row.updatedAt || 0 });
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * @param {string} url
 * @param {Blob} blob
 */
export async function idbSetImage(url, blob) {
  const db = await openDb();
  if (!db || !url || !blob) return;
  try {
    const tx = db.transaction(IMAGE_STORE, "readwrite");
    tx.objectStore(IMAGE_STORE).put({
      url,
      blob,
      updatedAt: Date.now(),
      size: blob.size || 0,
    });
    await txDone(tx);
  } catch {
    // ignore
  }
}

/** Convert data URL → Blob for compact IDB storage */
export function dataUrlToBlob(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    return null;
  }
  try {
    const [header, b64] = dataUrl.split(",");
    const mime = /data:([^;]+)/.exec(header)?.[1] || "image/jpeg";
    const bin = atob(b64 || "");
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Same-origin proxy for Firebase Storage (CORS). */
export function getProxiedFetchUrl(url) {
  if (typeof window === "undefined" || !url) return url;
  if (!url.startsWith("https://firebasestorage.googleapis.com/")) return url;
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return (
      "/storage-proxy" +
      url.slice("https://firebasestorage.googleapis.com".length)
    );
  }
  return "/api/storage-proxy?url=" + encodeURIComponent(url);
}

const objectUrlMemo = new Map();

/**
 * Return a blob: URL for a remote image, using IDB when possible.
 * @param {string} remoteUrl
 * @returns {Promise<string | null>}
 */
export async function getCachedImageObjectUrl(remoteUrl) {
  if (!remoteUrl) return null;
  if (remoteUrl.startsWith("blob:") || remoteUrl.startsWith("data:")) {
    return remoteUrl;
  }
  if (objectUrlMemo.has(remoteUrl)) return objectUrlMemo.get(remoteUrl);

  const cached = await idbGetImage(remoteUrl);
  if (cached?.blob) {
    const obj = URL.createObjectURL(cached.blob);
    objectUrlMemo.set(remoteUrl, obj);
    return obj;
  }

  try {
    const res = await fetch(getProxiedFetchUrl(remoteUrl), {
      mode: "cors",
      credentials: "omit",
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size < 32) return null;
    void idbSetImage(remoteUrl, blob);
    const obj = URL.createObjectURL(blob);
    objectUrlMemo.set(remoteUrl, obj);
    return obj;
  } catch {
    return null;
  }
}

/**
 * Prefetch remote image URLs into IDB without creating object URLs.
 * @param {string[]} urls
 * @param {number} [limit=40]
 */
export async function prefetchImagesToIdb(urls, limit = 40) {
  const list = [...new Set((urls || []).filter(Boolean))].slice(0, limit);
  for (const url of list) {
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("/")) {
      continue;
    }
    try {
      const existing = await idbGetImage(url);
      if (existing?.blob && Date.now() - existing.updatedAt < IMAGE_TTL_MS) {
        continue;
      }
      const res = await fetch(getProxiedFetchUrl(url), {
        mode: "cors",
        credentials: "omit",
      });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob?.size > 32) await idbSetImage(url, blob);
    } catch {
      // ignore per-url failures
    }
  }
}

/** Firestore Timestamps → ISO for IDB */
export function serializeForIdb(value) {
  if (value == null) return value;
  if (typeof value?.toDate === "function") {
    try {
      return value.toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) return value.map(serializeForIdb);
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = serializeForIdb(v);
    }
    return out;
  }
  return value;
}
