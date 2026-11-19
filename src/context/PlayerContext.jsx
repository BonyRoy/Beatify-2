import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { toast } from "react-toastify";
import { useListeningHistory } from "./ListeningHistoryContext";
import { useCreateAccount } from "./CreateAccountContext";
import {
  checkGuestCanPlay,
  addGuestPlay,
  GUEST_PLAYS_MAX,
} from "../utils/guestPlayLimit";
import { sortTracksByRelevance } from "../utils/trackRelevanceUtils";

const PlayerContext = createContext();
const SESSION_PLAYED_KEY = "beatify_session_played";
const SESSION_PLAYED_MAX = 100;

const getSessionPlayedArray = () => {
  try {
    const raw = sessionStorage.getItem(SESSION_PLAYED_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
};

const addToSessionPlayed = (id) => {
  if (!id) return;
  const sid = String(id).trim();
  if (!sid) return;
  try {
    const arr = getSessionPlayedArray();
    if (arr.some((x) => String(x) === sid)) return;
    arr.push(sid);
    if (arr.length > SESSION_PLAYED_MAX) {
      arr.shift();
    }
    sessionStorage.setItem(SESSION_PLAYED_KEY, JSON.stringify(arr));
  } catch (e) {
    console.warn("Failed to save session played:", e);
  }
};

const clearSessionPlayed = () => {
  try {
    sessionStorage.removeItem(SESSION_PLAYED_KEY);
  } catch {}
};

export const usePlayer = () => {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
};

export const PlayerProvider = ({ children }) => {
  const { getTopArtists, lastSongs } = useListeningHistory();
  const { isLoggedIn } = useCreateAccount();

  // Clear session-played list on app load/reload
  useEffect(() => {
    clearSessionPlayed();
  }, []);

  // Show toast when guest limit renews (on app load if data was > 24h old)
  useEffect(() => {
    if (isLoggedIn) return;
    const { renewed } = checkGuestCanPlay();
    if (renewed) {
      toast.info(
        `Your daily listening limit has been renewed! Listen to ${GUEST_PLAYS_MAX} more songs.`
      );
    }
  }, [isLoggedIn]);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.7);
  const [playlist, setPlaylist] = useState([]);
  const [fullMusicList, setFullMusicList] = useState([]);
  /** When false (curated playlist from Home), next track never pulls from the full catalog. */
  const [allowCatalogRecommendations, setAllowCatalogRecommendations] =
    useState(true);

  const rankedCatalog = useMemo(() => {
    if (!isLoggedIn) return null;
    const topArtists = getTopArtists(3);
    if (!lastSongs.length && !topArtists.length) return null;
    return sortTracksByRelevance(fullMusicList, topArtists, lastSongs);
  }, [fullMusicList, getTopArtists, isLoggedIn, lastSongs]);

  /**
   * Audio `timeupdate` fires often; each `setCurrentTime` re-renders every `usePlayer()` consumer
   * (including a large Footer). That can block the main thread and make fullscreen video/canvas
   * rAF look “stuck” while native `<audio>` keeps playing. Throttle UI time; always flush on seeks.
   */
  const timeThrottleRef = useRef({ lastMs: 0, lastVal: -1 });

  const flushCurrentTime = useCallback((time) => {
    const t = typeof time === "number" && Number.isFinite(time) ? time : 0;
    timeThrottleRef.current = { lastMs: performance.now(), lastVal: t };
    setCurrentTime(t);
  }, []);

  const updateTime = useCallback((time) => {
    const t = typeof time === "number" && Number.isFinite(time) ? time : 0;
    const pr = timeThrottleRef.current;
    const now = performance.now();
    const bigJump = pr.lastVal < 0 || Math.abs(t - pr.lastVal) >= 0.35;
    if (!bigJump && now - pr.lastMs < 150) return;
    pr.lastMs = now;
    pr.lastVal = t;
    setCurrentTime(t);
  }, []);

  const seekTo = useCallback(
    (time) => {
      flushCurrentTime(time);
    },
    [flushCurrentTime],
  );

  const selectTrack = (
    track,
    tracksList = null,
    { allowCatalog = true } = {},
  ) => {
    const currentId = currentTrack?.uuid || currentTrack?.id;
    const trackId = track?.uuid || track?.id;
    const isCurrentTrack = track && currentId && currentId === trackId;

    // Guest limit: 4 songs per day for non-logged-in users
    if (!isLoggedIn && track && !isCurrentTrack) {
      const { canPlay, renewed } = checkGuestCanPlay();
      if (renewed) {
        toast.info(
          `Your daily listening limit has been renewed! Listen to ${GUEST_PLAYS_MAX} more songs.`
        );
      }
      if (!canPlay) {
        toast.warning(
          `You've reached your daily limit of ${GUEST_PLAYS_MAX} songs. Sign in for unlimited listening!`
        );
        return;
      }
    }

    // Update playlist if tracksList is provided
    if (tracksList && Array.isArray(tracksList)) {
      setPlaylist(tracksList);
      setAllowCatalogRecommendations(allowCatalog);
    }

    if (isCurrentTrack) return;

    setCurrentTrack(track);
    flushCurrentTime(0);
    setIsPlaying(true);
    // Track starts immediately for session repeat avoidance and the guest limit.
    if (track) {
      const tid = track.uuid ?? track.id;
      if (tid) addToSessionPlayed(String(tid));
      if (!isLoggedIn && tid) addGuestPlay(String(tid));
    }
  };

  const getCurrentTrackIndex = () => {
    if (!currentTrack || !playlist.length) return -1;
    const trackId = currentTrack.uuid || currentTrack.id;
    return playlist.findIndex((track) => (track.uuid || track.id) === trackId);
  };

  const playNextTrack = () => {
    const sessionArr = getSessionPlayedArray();
    const sessionPlayed = new Set(sessionArr.map((x) => String(x)));
    const isInSessionPlayed = (t) => {
      const uid = t?.uuid != null ? String(t.uuid) : null;
      const iid = t?.id != null ? String(t.id) : null;
      return (uid && sessionPlayed.has(uid)) || (iid && sessionPlayed.has(iid));
    };

    const currentIndex = getCurrentTrackIndex();
    const catalog = rankedCatalog || fullMusicList;
    let candidates;
    if (currentIndex >= 0 && playlist.length > 0) {
      const afterCurrent = playlist.slice(currentIndex + 1);
      candidates = afterCurrent.length > 0 ? afterCurrent : playlist;
    } else if (!allowCatalogRecommendations && playlist.length > 0) {
      candidates = playlist;
    } else {
      candidates = catalog.length > 0 ? catalog : playlist;
    }
    if (candidates.length === 0) return;

    // Only pick tracks NOT in beatify_session_played
    const notPlayed = candidates.filter((t) => !isInSessionPlayed(t));
    let nextTrack;
    if (notPlayed.length > 0) {
      nextTrack = notPlayed[0];
    } else if (!allowCatalogRecommendations && playlist.length > 0) {
      // Curated playlist: loop within the list only (no catalog recommendations)
      nextTrack = playlist[0];
    } else {
      // Continue with the best available catalog match when there is listening history.
      const pool = catalog.length > 0 ? catalog : candidates;
      const notInSession = pool.filter((t) => !isInSessionPlayed(t));
      if (notInSession.length > 0) {
        nextTrack = rankedCatalog
          ? notInSession[0]
          : notInSession[Math.floor(Math.random() * notInSession.length)];
      } else {
        // Entire catalog in session: pick oldest from session
        for (const oldId of sessionArr) {
          const oldStr = String(oldId);
          const t = pool.find(
            (c) =>
              String(c?.uuid ?? "") === oldStr || String(c?.id ?? "") === oldStr,
          );
          if (t) {
            nextTrack = t;
            break;
          }
        }
        if (!nextTrack) nextTrack = pool[0];
      }
    }

    if (nextTrack) selectTrack(nextTrack);
  };

  const playPreviousTrack = () => {
    const currentIndex = getCurrentTrackIndex();
    if (currentIndex > 0) {
      const prevTrack = playlist[currentIndex - 1];
      selectTrack(prevTrack);
    } else if (currentIndex === 0 && currentTime > 3) {
      // If less than 3 seconds, restart current track, otherwise go to previous
      flushCurrentTime(0);
    } else if (currentIndex === 0) {
      // Restart current track if at the beginning
      flushCurrentTime(0);
    }
  };

  const togglePlayPause = () => {
    setIsPlaying((prev) => !prev);
  };

  const setVolumeLevel = (level) => {
    setVolume(level);
  };

  const updateDuration = (dur) => {
    setDuration(dur);
  };

  const setPlaying = (playing) => {
    setIsPlaying(playing);
  };

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        volume,
        playlist,
        selectTrack,
        togglePlayPause,
        seekTo,
        setVolumeLevel,
        updateTime,
        updateDuration,
        setPlaying,
        playNextTrack,
        playPreviousTrack,
        setFullMusicList,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};
