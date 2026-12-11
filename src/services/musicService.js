import { collection, getDocs, query, orderBy } from "firebase/firestore";
import { db } from "../firebase/config";
import {
  idbGetKv,
  idbSetKv,
  idbDeleteKv,
  serializeForIdb,
  prefetchImagesToIdb,
} from "../utils/beatifyIdb";

const IDB_MUSIC_KEY = "music_list_v1";

/** In-memory catalog; avoids repeated Firestore reads when many components call fetchMusicList */
let musicListCache = null;
let musicListInflight = null;
let backgroundRefresh = null;

/** Call after admin adds/removes tracks so next fetch gets fresh data */
export const invalidateMusicListCache = () => {
  musicListCache = null;
  void idbDeleteKv(IDB_MUSIC_KEY);
};

async function fetchMusicListFromNetwork() {
  const q = query(collection(db, "music"), orderBy("uploadedAt", "desc"));
  const querySnapshot = await getDocs(q);
  const tracks = [];

  querySnapshot.forEach((docSnap) => {
    tracks.push(
      serializeForIdb({
        id: docSnap.id,
        ...docSnap.data(),
      }),
    );
  });

  musicListCache = tracks;
  void idbSetKv(IDB_MUSIC_KEY, tracks);

  // Warm cover blobs for the first page of tracks (non-blocking)
  const coverUrls = tracks
    .slice(0, 48)
    .map((t) => t.coverUrl || t.artworkUrl || t.albumArtUrl)
    .filter(Boolean);
  void prefetchImagesToIdb(coverUrls, 48);

  return tracks;
}

function refreshMusicListInBackground() {
  if (backgroundRefresh || musicListInflight) return;
  backgroundRefresh = fetchMusicListFromNetwork()
    .catch(() => null)
    .finally(() => {
      backgroundRefresh = null;
    });
}

/**
 * Fetch all music tracks from Firestore.
 * IndexedDB + memory cache: UI can paint instantly, then quietly revalidate.
 * Concurrent callers share one network request.
 */
export const fetchMusicList = async ({ force = false } = {}) => {
  if (!force && musicListCache) {
    refreshMusicListInBackground();
    return musicListCache;
  }

  if (!force) {
    const cached = await idbGetKv(IDB_MUSIC_KEY);
    if (Array.isArray(cached?.value) && cached.value.length > 0) {
      musicListCache = cached.value;
      refreshMusicListInBackground();
      return cached.value;
    }
  }

  if (musicListInflight) return musicListInflight;

  musicListInflight = (async () => {
    try {
      return await fetchMusicListFromNetwork();
    } finally {
      musicListInflight = null;
    }
  })();

  return musicListInflight;
};

/**
 * Format duration from seconds to MM:SS format
 * @param {number|string} seconds - Duration in seconds
 * @returns {string} Formatted duration string
 */
export const formatDuration = (seconds) => {
  if (!seconds) return "0:00";

  const totalSeconds =
    typeof seconds === "string" ? parseFloat(seconds) : seconds;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};
