import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { useSearchParams } from "react-router-dom";
import DownloadModal from "../components/DownloadModal";
import { useRequestSong } from "../context/RequestSongContext";
import { useFeedback } from "../context/FeedbackContext";
import {
  dispatchFavoritesChanged,
  FAVORITES_LOADED,
} from "../components/ListeningStatsSync";
import Playlist from "../components/Playlist";
import DiscoveryHero from "../components/DiscoveryHero";
import Artists, { trackMatchesSelectedArtist } from "../components/Artists";
import MobileTopTracksSection from "../components/MobileTopTracksSection";
import TopListenedArtistsPodium from "../components/TopListenedArtistsPodium";
import { Disc3, LayoutGrid, ListMusic } from "lucide-react";
import EraScrollSection from "../components/EraScrollSection";
import { fetchMusicList } from "../services/musicService";
import { usePlayer } from "../context/PlayerContext";
import { useAlbumArt } from "../context/AlbumArtContext";
import { useTrackPlayCounts } from "../context/TrackPlayCountsContext";
import { useCreateAccount } from "../context/CreateAccountContext";
import { useListeningHistory } from "../context/ListeningHistoryContext";
import { usePlaylist } from "../context/PlaylistContext";
import { fuzzyMatchesAny } from "../utils/searchUtils";
import { sortTracksByRelevance } from "../utils/trackRelevanceUtils";
import { THEME_OPTIONS } from "../utils/themeOptions";
import { MOODS_IMAGES } from "../utils/moodsImages";
import { getTrackFormatTag } from "../utils/trackMediaKind";
import { allArtists } from "../data/topArtists";
import albumArtwork from "../data/albumArtwork.json";
import "./Home.css";

const MIN_ALBUM_TRACKS = 5;
const FEATURED_ALBUM_KEYS = new Set([
  "aashiqui 2",
  "agneepath",
  "ajab prem ki ghazab kahani",
  "bajrangi bhaijaan",
  "chhichhore",
  "desi boyz",
  "ek villain",
  "fighter",
  "gangster",
  "heropanti",
  "i hate luv storys",
  "jab we met",
  "jannat 2",
  "jawan",
  "kabir singh",
  "murder 2",
  "om shanti om",
  "partner",
  "pk",
  "raaz",
  "rab ne bana di jodi",
  "ready",
  "stree",
  "ta ra rum pum",
  "tamasha",
  "tees maar khan",
  "tum mile",
  "wanted",
  "yeh jawaani hai deewani",
]);
const EXCLUDED_ALBUM_KEYS = new Set(["rakshak", "single", "the hunting party"]);

const albumKey = (name) =>
  (name || "").trim().replace(/\s+/g, " ").toLowerCase();

const getAlbumCover = ({ key, artwork }) => {
  const filename = Object.hasOwn(albumArtwork, key) ? albumArtwork[key] : null;
  return filename ? `/album-art/${filename}` : artwork;
};

const getBrowseAlbums = (tracks) => {
  const albums = new Map();
  for (const track of tracks) {
    const key = albumKey(track.album);
    if (!key || EXCLUDED_ALBUM_KEYS.has(key)) continue;

    const artwork = track.coverUrl || track.artworkUrl || track.albumArtUrl;
    const album = albums.get(key);
    if (album) {
      album.count += 1;
      album.artwork ||= artwork;
    } else {
      albums.set(key, { key, name: track.album.trim(), count: 1, artwork });
    }
  }

  return [...albums.values()]
    .filter(({ key, count }) =>
      count >= MIN_ALBUM_TRACKS || FEATURED_ALBUM_KEYS.has(key),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
};

const DownloadIcon = ({ filled }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const FavoriteIcon = ({ filled }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
);

const MusicIcon = () => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9 18V5l12-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="18" cy="16" r="3" />
  </svg>
);

const MusicIconGradient = () => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    className="home__music-icon-gradient"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <defs>
      <linearGradient id="tracks-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#06b6d4" />
        <stop offset="50%" stopColor="#3b82f6" />
        <stop offset="100%" stopColor="#8b5cf6" />
      </linearGradient>
    </defs>
    <path d="M9 18V5l12-2v13" stroke="url(#tracks-gradient)" />
    <circle cx="6" cy="18" r="3" stroke="url(#tracks-gradient)" />
    <circle cx="18" cy="16" r="3" stroke="url(#tracks-gradient)" />
  </svg>
);

const MoodsIconGradient = () => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    className="home__era-icon-gradient"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <defs>
      <linearGradient id="moods-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#06b6d4" />
        <stop offset="50%" stopColor="#3b82f6" />
        <stop offset="100%" stopColor="#8b5cf6" />
      </linearGradient>
    </defs>
    <path
      d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"
      stroke="url(#moods-gradient)"
    />
    <path d="M20 2v4" stroke="url(#moods-gradient)" />
    <path d="M22 4h-4" stroke="url(#moods-gradient)" />
    <circle cx="4" cy="20" r="2" stroke="url(#moods-gradient)" />
  </svg>
);

// Extract year from releaseDate (handles "2020", "2020-01-15", "2020-01", etc.)
const getYearFromReleaseDate = (releaseDate) => {
  if (!releaseDate) return null;
  const str = String(releaseDate).trim();
  const year = parseInt(str.slice(0, 4), 10);
  return !isNaN(year) && year >= 1900 && year <= 2100 ? year : null;
};

const formatReleaseDateForDisplay = (releaseDate) => {
  if (!releaseDate) return "—";
  const str = String(releaseDate).trim();
  if (!str) return "—";
  if (/^\d{4}$/.test(str)) return str;
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }
  return str;
};

// Map year to era label
const getEraFromYear = (year) => {
  if (!year) return null;
  if (year >= 1940 && year <= 1949) return "40s";
  if (year >= 1950 && year <= 1959) return "50s";
  if (year >= 1960 && year <= 1969) return "60s";
  if (year >= 1970 && year <= 1979) return "70s";
  if (year >= 1980 && year <= 1989) return "80s";
  if (year >= 1990 && year <= 1999) return "90s";
  if (year >= 2000 && year <= 2009) return "2000s";
  if (year >= 2010 && year <= 2019) return "2010s";
  if (year >= 2020 && year <= 2029) return "2020s";
  return null;
};

// Era (years) display order
const ERA_ORDER = [
  "40s",
  "50s",
  "60s",
  "70s",
  "80s",
  "90s",
  "2000s",
  "2010s",
  "2020s",
];

/** Firestore Timestamp, seconds, or millis — for sorting newest upload first */
const getUploadedAtMs = (track) => {
  const ts = track?.uploadedAt;
  if (!ts) return 0;
  if (typeof ts?.toMillis === "function") return ts.toMillis();
  if (typeof ts?.seconds === "number") return ts.seconds * 1000;
  if (typeof ts === "number") return ts;
  return 0;
};

const MusicTrack = ({
  track,
  onDownloadClick,
  onFavoriteToggle,
  onTrackClick,
  favorites,
  downloads,
  isSelected,
  isPlaying = false,
}) => {
  const { getAlbumArt, fetchAlbumArt } = useAlbumArt();
  const { getPlayCount } = useTrackPlayCounts();
  const trackRowRef = useRef(null);

  // Use UUID if available, otherwise fall back to track ID (matching reference implementation)
  const trackIdentifier = track.uuid || track.id;
  const isFavorite = favorites.includes(trackIdentifier);
  const isDownloaded = downloads.includes(trackIdentifier);

  // Refs for overflow detection
  const titleRef = useRef(null);
  const artistRef = useRef(null);
  const [shouldScrollTitle, setShouldScrollTitle] = useState(false);
  const [shouldScrollArtist, setShouldScrollArtist] = useState(false);
  const [titleDuration, setTitleDuration] = useState(20);
  const [artistDuration, setArtistDuration] = useState(20);

  // Get album art - stored URL or cached extracted
  const albumArtUrl = getAlbumArt(track);
  const formatTag = getTrackFormatTag(track);

  // Lazy load embedded album art when track scrolls into view
  useEffect(() => {
    if (albumArtUrl || !track.fileUrl) return;

    const el = trackRowRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchAlbumArt(track);
        }
      },
      { rootMargin: "100px", threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [track, albumArtUrl, fetchAlbumArt]);

  // Constant scrolling speed in pixels per second
  const SCROLL_SPEED = 15; // pixels per second

  // Check if text overflows and needs scrolling
  useEffect(() => {
    const checkOverflow = () => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          if (titleRef.current) {
            const titleEl = titleRef.current;
            const wrapperEl = titleEl.closest(".track-row__title-wrapper");
            const innerEl = titleEl.closest(".track-row__title-inner");
            if (wrapperEl && innerEl) {
              const isOverflowing =
                titleEl.scrollWidth > wrapperEl.offsetWidth + 5;
              setShouldScrollTitle(isOverflowing);

              // Calculate duration based on inner container width (includes duplicate) for consistent speed
              // Animation moves -50% of inner container width, so distance = innerEl.scrollWidth / 2
              if (isOverflowing) {
                const totalWidth = innerEl.scrollWidth;
                const distance = totalWidth / 2; // Animation moves -50%
                const duration = distance / SCROLL_SPEED;
                setTitleDuration(Math.max(duration, 10)); // Minimum 10 seconds
              }
            }
          }
          if (artistRef.current) {
            const artistEl = artistRef.current;
            const wrapperEl = artistEl.closest(".track-row__artist-wrapper");
            const innerEl = artistEl.closest(".track-row__artist-inner");
            if (wrapperEl && innerEl) {
              const isOverflowing =
                artistEl.scrollWidth > wrapperEl.offsetWidth + 5;
              setShouldScrollArtist(isOverflowing);

              // Calculate duration based on inner container width (includes duplicate) for consistent speed
              // Animation moves -50% of inner container width, so distance = innerEl.scrollWidth / 2
              if (isOverflowing) {
                const totalWidth = innerEl.scrollWidth;
                const distance = totalWidth / 2; // Animation moves -50%
                const duration = distance / SCROLL_SPEED;
                setArtistDuration(Math.max(duration, 10)); // Minimum 10 seconds
              }
            }
          }
        }, 100);
      });
    };

    checkOverflow();
    const resizeHandler = () => checkOverflow();
    window.addEventListener("resize", resizeHandler);
    return () => {
      window.removeEventListener("resize", resizeHandler);
    };
  }, [track.name, track.artist]);

  const handleRowClick = (e) => {
    // Don't trigger track selection if clicking on buttons
    if (e.target.closest(".track-row__actions") || e.target.closest("button")) {
      return;
    }
    onTrackClick(track);
  };

  return (
    <div
      ref={trackRowRef}
      className={`track-row ${isSelected ? "track-row--selected" : ""} ${isPlaying ? "track-row--playing" : ""}`}
      onClick={handleRowClick}
      data-track-id={trackIdentifier}
    >
      <div
        className={`track-row__art-wrapper ${isPlaying ? "track-row__art-wrapper--playing" : ""}`}
      >
        {albumArtUrl ? (
          <img
            className="track-row__art"
            src={albumArtUrl}
            alt={`${track.name} album art`}
          />
        ) : (
          <div className="track-row__art track-row__art--placeholder">
            <MusicIcon />
          </div>
        )}
      </div>
      <div className="track-row__info">
        <div className="track-row__title-wrapper">
          <div
            className={`track-row__title-inner ${shouldScrollTitle ? "track-row__text--scroll" : ""}`}
            style={
              shouldScrollTitle
                ? { "--scroll-duration": `${titleDuration}s` }
                : {}
            }
          >
            <p ref={titleRef} className="track-row__title">
              {track.name}
            </p>
            {shouldScrollTitle && (
              <p className="track-row__title track-row__text--duplicate">
                {track.name}
              </p>
            )}
          </div>
        </div>
        <div className="track-row__artist-wrapper">
          <div
            className={`track-row__artist-inner ${shouldScrollArtist ? "track-row__text--scroll" : ""}`}
            style={
              shouldScrollArtist
                ? { "--scroll-duration": `${artistDuration}s` }
                : {}
            }
          >
            <p ref={artistRef} className="track-row__artist">
              {track.artist}
            </p>
            {shouldScrollArtist && (
              <p className="track-row__artist track-row__text--duplicate">
                {track.artist}
              </p>
            )}
          </div>
        </div>
        <p className="track-row__plays">
          {getPlayCount(trackIdentifier)}{" "}
          {getPlayCount(trackIdentifier) === 1 ? "play" : "plays"} this week
        </p>
      </div>
      <div className="track-row__actions">
        {formatTag && (
          <span className="track-row__format-tag" aria-hidden="true">
            {formatTag}
          </span>
        )}
        <button
          type="button"
          className="track-row__icon-btn"
          onClick={() => onDownloadClick(track)}
          aria-label={isDownloaded ? "Remove download" : "Download"}
        >
          <DownloadIcon filled={isDownloaded} />
        </button>
        <button
          type="button"
          className={`track-row__icon-btn track-row__icon-btn--fav ${isFavorite ? "track-row__icon-btn--active" : ""}`}
          onClick={() => onFavoriteToggle(trackIdentifier)}
          aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
        >
          <FavoriteIcon filled={isFavorite} />
        </button>
      </div>
    </div>
  );
};

const ClearIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const Home = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768);

  // Check if mobile on mount and resize
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Default home: playlist column on all breakpoints; `view=track` shows tracks-first mobile layout
  const defaultView = "playlist";
  const rawView = searchParams.get("view") || defaultView;
  // Moods entry is disabled for now — fall back to tracks
  const view = rawView === "moods" ? "track" : rawView;
  const mobileView = view === "home" ? "playlist" : view;
  const showDiscovery = !isMobile || mobileView === "playlist";
  const showFavorites = searchParams.get("favorites") === "true";
  const selectedArtist = searchParams.get("artist");
  const selectedAlbum = albumKey(searchParams.get("album"));
  const selectedPlaylist = searchParams.get("playlist");
  const selectedEra = searchParams.get("era") || "";
  const selectedTheme = searchParams.get("theme") || "";
  const searchQuery = searchParams.get("search") || "";
  const {
    selectTrack,
    currentTrack,
    setFullMusicList,
    isPlaying,
  } = usePlayer();
  const { openRequestSong } = useRequestSong();
  const { openFeedback } = useFeedback();
  const { isLoggedIn } = useCreateAccount();
  const { getTopArtists, lastSongs } = useListeningHistory();
  const { counts: playCounts } = useTrackPlayCounts();
  const { fetchAlbumArt } = useAlbumArt();
  const { playlistTrackIds, playlistImages } = usePlaylist();

  const [musicList, setMusicList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [selectedTrack, setSelectedTrack] = useState(null);
  const [visibleCount, setVisibleCount] = useState(15);
  const [latestUploadsFirst, setLatestUploadsFirst] = useState(false);
  const sidebarContentRef = useRef(null);
  const preloadedRef = useRef(false);

  // While this screen is active, return to the playing song only after the
  // tracks list has been idle for 25 seconds. This moves the viewport only.
  useEffect(() => {
    if (!isPlaying || !currentTrack || !sidebarContentRef.current) return;

    const scrollContainer = sidebarContentRef.current;
    const trackId = currentTrack.uuid || currentTrack.id;
    let inactivityTimer = null;
    let isAutoScrolling = false;

    const scrollToPlayingTrack = () => {
      const trackEl = Array.from(
        scrollContainer.querySelectorAll("[data-track-id]"),
      ).find((element) => element.dataset.trackId === String(trackId));
      if (!trackEl) return;
      const trackRect = trackEl.getBoundingClientRect();
      const containerRect = scrollContainer.getBoundingClientRect();
      const targetTop = Math.max(
        0,
        scrollContainer.scrollTop + trackRect.top - containerRect.top - 8,
      );

      if (Math.abs(scrollContainer.scrollTop - targetTop) < 4) return;
      isAutoScrolling = true;
      scrollContainer.scrollTo({ top: targetTop, behavior: "smooth" });
      window.setTimeout(() => {
        isAutoScrolling = false;
      }, 700);
    };

    const resetTimer = () => {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(scrollToPlayingTrack, 25000);
    };

    const handleUserScroll = () => {
      if (!isAutoScrolling) resetTimer();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        resetTimer();
      } else if (inactivityTimer) {
        clearTimeout(inactivityTimer);
        inactivityTimer = null;
      }
    };

    if (document.visibilityState === "visible") resetTimer();
    scrollContainer.addEventListener("scroll", handleUserScroll, {
      passive: true,
    });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      scrollContainer.removeEventListener("scroll", handleUserScroll);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isPlaying, currentTrack]);

  useEffect(() => {
    loadMusicList();

    // Load downloads from localStorage
    const loadDownloads = () => {
      try {
        const saved = localStorage.getItem("downloads");
        if (saved) setDownloads(JSON.parse(saved));
      } catch {}
    };
    loadDownloads();

    // Favorites: when logged in, use Firebase only (via FAVORITES_LOADED). When not logged in, use localStorage.
    const loadFavoritesFromStorage = () => {
      try {
        const saved = localStorage.getItem("favorites");
        setFavorites(saved ? JSON.parse(saved) : []);
      } catch {
        setFavorites([]);
      }
    };

    if (!isLoggedIn) {
      loadFavoritesFromStorage();
    }

    const handler = (e) => {
      const favs = e?.detail;
      setFavorites(
        Array.isArray(favs)
          ? favs
          : (() => {
              try {
                const saved = localStorage.getItem("favorites");
                return saved ? JSON.parse(saved) : [];
              } catch {
                return [];
              }
            })(),
      );
    };
    window.addEventListener(FAVORITES_LOADED, handler);
    return () => window.removeEventListener(FAVORITES_LOADED, handler);
  }, [isLoggedIn]);

  // When in favorites view and user removes all favorites, exit favorites view
  useEffect(() => {
    if (showFavorites && favorites.length === 0) {
      const newParams = new URLSearchParams(searchParams);
      newParams.delete("favorites");
      setSearchParams(newParams);
    }
  }, [showFavorites, favorites.length, searchParams, setSearchParams]);

  const loadMusicList = async () => {
    try {
      setLoading(true);
      setError(null);
      const tracks = await fetchMusicList();
      setMusicList(tracks);
      setFullMusicList(tracks);
    } catch (err) {
      console.error("Error loading music list:", err);
      setError(
        "Failed to load music. Please check your Firebase configuration.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadClick = (track) => {
    setSelectedTrack(track);
    setIsDownloadModalOpen(true);
  };

  const handleDownload = () => {
    if (selectedTrack) {
      // Use UUID if available, otherwise use track ID
      const trackIdentifier = selectedTrack.uuid || selectedTrack.id;

      // Add to downloads
      const newDownloads = [...downloads, trackIdentifier];
      setDownloads(newDownloads);
      localStorage.setItem("downloads", JSON.stringify(newDownloads));

      // Trigger actual download if fileUrl is available (matching reference implementation)
      if (selectedTrack.fileUrl) {
        const link = document.createElement("a");
        link.href = selectedTrack.fileUrl;
        link.download = selectedTrack.name || "track";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    }
    setIsDownloadModalOpen(false);
  };

  const handleFavoriteToggle = (trackIdentifier) => {
    const newFavorites = favorites.includes(trackIdentifier)
      ? favorites.filter((id) => id !== trackIdentifier)
      : [...favorites, trackIdentifier];
    setFavorites(newFavorites);
    localStorage.setItem("favorites", JSON.stringify(newFavorites));
    dispatchFavoritesChanged();
  };

  // Reset visible count when filter changes
  useEffect(() => {
    setVisibleCount(15);
  }, [
    searchQuery,
    showFavorites,
    selectedArtist,
    selectedAlbum,
    selectedPlaylist,
    selectedEra,
    latestUploadsFirst,
  ]);

  useEffect(() => {
    if (selectedPlaylist) setLatestUploadsFirst(false);
  }, [selectedPlaylist]);

  useEffect(() => {
    if (!isLoggedIn) setLatestUploadsFirst(false);
  }, [isLoggedIn]);

  // Extract available eras from music list (eras that have at least one track)
  const availableEras = useMemo(() => {
    const eraSet = new Set();
    musicList.forEach((track) => {
      const year = getYearFromReleaseDate(track.releaseDate);
      const era = getEraFromYear(year);
      if (era) eraSet.add(era);
    });
    return ERA_ORDER.filter((e) => eraSet.has(e));
  }, [musicList]);

  // Extract available themes from music list (themes that appear in at least one track's genre)
  const availableThemes = useMemo(() => {
    return THEME_OPTIONS.filter((theme) =>
      musicList.some((track) => {
        const genreStr = String(track.genre || "").trim();
        return genreStr && genreStr.includes(theme);
      }),
    );
  }, [musicList]);

  const browseAlbums = useMemo(() => getBrowseAlbums(musicList), [musicList]);
  const discoveryItems = [
    ...browseAlbums.map((album) => ({
      key: album.key,
      name: album.name,
      type: "album",
      cover: getAlbumCover(album),
    })),
    ...playlistImages.map((playlist) => ({
      key: playlist.id ?? playlist.label,
      name: playlist.label,
      type: "playlist",
      cover: playlist.isUserPlaylist ? null : `/playlistbg/${playlist.image || "thar.png"}`,
      userPlaylistId: playlist.isUserPlaylist ? playlist.id : null,
    })),
  ];
  const selectedAlbumName = browseAlbums.find(
    ({ key }) => key === selectedAlbum,
  )?.name;

  const weeklyTopTracks = useMemo(
    () => musicList
      .filter((track) => playCounts[track.uuid || track.id] > 0)
      .sort((a, b) => playCounts[b.uuid || b.id] - playCounts[a.uuid || a.id])
      .slice(0, 10),
    [musicList, playCounts],
  );

  // Filter music list based on search, favorites filter, artist selection, or playlist selection
  const filteredMusicList = useMemo(() => {
    let filtered = musicList;

    // Apply playlist filter first if present (highest priority)
    if (selectedPlaylist) {
      if (selectedPlaylist === "Top 10 of the Week") {
        filtered = weeklyTopTracks;
      } else if (playlistTrackIds[selectedPlaylist]) {
        const playlistUuids = playlistTrackIds[selectedPlaylist];
        if (playlistUuids.length > 0) {
          filtered = filtered.filter((track) => {
            const trackIdentifier = track.uuid || track.id;
            return playlistUuids.includes(trackIdentifier);
          });
        } else {
          return [];
        }
      }
    }

    // Apply favorites filter if present (and no playlist selected)
    if (!selectedPlaylist && showFavorites) {
      filtered = filtered.filter((track) => {
        const trackIdentifier = track.uuid || track.id;
        return favorites.includes(trackIdentifier);
      });
    }

    // Apply artist filter if present (works within playlist or standalone, but not with favorites)
    if (!showFavorites && selectedArtist) {
      filtered = filtered.filter((track) =>
        trackMatchesSelectedArtist(track.artist || "", selectedArtist),
      );
    }

    // Apply era filter if present
    if (selectedEra) {
      filtered = filtered.filter((track) => {
        const year = getYearFromReleaseDate(track.releaseDate);
        return getEraFromYear(year) === selectedEra;
      });
    }

    // Apply theme filter if present (genre contains theme)
    if (selectedTheme) {
      filtered = filtered.filter((track) => {
        const genreStr = String(track.genre || "").trim();
        return genreStr && genreStr.includes(selectedTheme);
      });
    }

    if (selectedAlbum) {
      filtered = filtered.filter((track) => albumKey(track.album) === selectedAlbum);
    }

    // Finally apply search filter if present (fuzzy match, ~75% similarity)
    if (searchQuery) {
      filtered = filtered.filter((track) =>
        fuzzyMatchesAny(
          searchQuery,
          track.name,
          track.artist,
          track.album,
          track.genre,
        ),
      );
    }

    return filtered;
  }, [
    musicList,
    searchQuery,
    showFavorites,
    selectedArtist,
    selectedAlbum,
    selectedPlaylist,
    selectedEra,
    selectedTheme,
    favorites,
    weeklyTopTracks,
    playlistTrackIds,
  ]);

  // Optional: newest upload first (no curated playlist). Else relevance for logged-in users.
  const sortedMusicList = useMemo(() => {
    if (latestUploadsFirst && !selectedPlaylist) {
      return [...filteredMusicList].sort(
        (a, b) => getUploadedAtMs(b) - getUploadedAtMs(a),
      );
    }
    if (!isLoggedIn || selectedPlaylist === "Top 10 of the Week") return filteredMusicList;
    return sortTracksByRelevance(
      filteredMusicList,
      getTopArtists(3),
      lastSongs,
      musicList,
      { diversify: !selectedPlaylist },
    );
  }, [
    latestUploadsFirst,
    selectedPlaylist,
    isLoggedIn,
    filteredMusicList,
    musicList,
    getTopArtists,
    lastSongs,
  ]);

  const handleMobileTopTrackClick = useCallback(
    (track) => {
      selectTrack(track, weeklyTopTracks);
    },
    [selectTrack, weeklyTopTracks],
  );

  const handleTrackClick = useCallback(
    (track) => {
      selectTrack(track, sortedMusicList, {
        allowCatalog: !selectedPlaylist && !selectedAlbum,
      });
    },
    [selectTrack, sortedMusicList, selectedPlaylist, selectedAlbum],
  );

  // Listen for playArtist event from artist card play button
  useEffect(() => {
    const handlePlayArtist = () => {
      if (sortedMusicList.length > 0) {
        handleTrackClick(sortedMusicList[0]);
      }
    };
    window.addEventListener("playArtist", handlePlayArtist);
    return () => window.removeEventListener("playArtist", handlePlayArtist);
  }, [sortedMusicList, handleTrackClick]);

  const handleCloseModal = () => {
    setIsDownloadModalOpen(false);
    setSelectedTrack(null);
  };

  // Keep the catalogue order intact. If the playing song is beyond the lazy
  // window, render through it so the idle viewport scroll can reach it.
  const renderedTrackCount = useMemo(() => {
    if (!currentTrack) return visibleCount;
    const currentId = currentTrack.uuid || currentTrack.id;
    const idx = sortedMusicList.findIndex(
      (t) => (t.uuid || t.id) === currentId,
    );
    return idx < 0 ? visibleCount : Math.max(visibleCount, idx + 1);
  }, [sortedMusicList, visibleCount, currentTrack]);
  const visibleTracks = useMemo(
    () => sortedMusicList.slice(0, renderedTrackCount),
    [sortedMusicList, renderedTrackCount],
  );
  const hasMore = renderedTrackCount < sortedMusicList.length;

  // On mobile: preload track images during 4 sec loading screen so they're ready when it fades
  useEffect(() => {
    if (
      !isMobile ||
      loading ||
      preloadedRef.current ||
      sortedMusicList.length === 0
    )
      return;
    preloadedRef.current = true;
    const toPreload = sortedMusicList.slice(0, 6);
    toPreload.forEach((track) => {
      if (
        !track?.coverUrl &&
        !track?.artworkUrl &&
        !track?.albumArtUrl &&
        track?.fileUrl
      ) {
        fetchAlbumArt(track);
      }
    });
  }, [isMobile, loading, sortedMusicList, fetchAlbumArt]);

  // Load more on scroll
  const loadMoreRef = useRef(null);
  useEffect(() => {
    if (!hasMore) return;
    const sentinel = loadMoreRef.current;
    const root = sidebarContentRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((n) => Math.min(n + 15, sortedMusicList.length));
        }
      },
      { root: root || null, rootMargin: "200px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, sortedMusicList.length]);

  const handleClearPlaylistFilter = () => {
    const newSearchParams = new URLSearchParams(searchParams);
    newSearchParams.delete("playlist");
    setSearchParams(newSearchParams);
  };

  const handleAlbumClick = (name) => {
    const params = new URLSearchParams({ view: "track", album: name });
    setSearchParams(params);
  };

  const handleArtistClick = useCallback(
    (artistName) => {
      const newSearchParams = new URLSearchParams(searchParams);
      if (selectedArtist === artistName) {
        newSearchParams.delete("artist");
      } else {
        newSearchParams.set("artist", artistName);
        newSearchParams.delete("album");
        newSearchParams.delete("favorites");
        newSearchParams.delete("playlist");
        if (isMobile && mobileView === "playlist") {
          newSearchParams.set("view", "track");
        }
        const savedArtists = JSON.parse(
          localStorage.getItem("selectedArtists") || "[]",
        );
        const filtered = savedArtists.filter((name) => name !== artistName);
        const updated = [artistName, ...filtered].slice(0, 4);
        localStorage.setItem("selectedArtists", JSON.stringify(updated));
      }
      setSearchParams(newSearchParams);
    },
    [searchParams, setSearchParams, selectedArtist, isMobile, mobileView],
  );

  const handleEraClick = useCallback(
    (era) => {
      const newSearchParams = new URLSearchParams(searchParams);
      if (selectedEra === era) {
        newSearchParams.delete("era");
      } else {
        newSearchParams.set("era", era);
        newSearchParams.delete("album");
        newSearchParams.delete("playlist");
        newSearchParams.delete("favorites");
        if (isMobile && mobileView === "playlist") {
          newSearchParams.set("view", "track");
        }
      }
      setSearchParams(newSearchParams);
    },
    [searchParams, setSearchParams, selectedEra, isMobile, mobileView],
  );

  const handleThemeClick = (theme) => {
    const newSearchParams = new URLSearchParams(searchParams);
    if (selectedTheme === theme) {
      newSearchParams.delete("theme");
    } else {
      newSearchParams.set("theme", theme);
      newSearchParams.delete("album");
      newSearchParams.delete("playlist");
      newSearchParams.delete("favorites");
    }
    setSearchParams(newSearchParams);
  };

  const handleClearEraFilter = () => {
    const newSearchParams = new URLSearchParams(searchParams);
    newSearchParams.delete("era");
    setSearchParams(newSearchParams);
  };

  const selectedTrackData = selectedTrack
    ? {
        name: selectedTrack.name,
        artist: selectedTrack.artist,
        movieName: selectedTrack.album || "",
        size: selectedTrack.fileSize
          ? `${(selectedTrack.fileSize / (1024 * 1024)).toFixed(1)} MB`
          : "Unknown size",
        releaseDate: formatReleaseDateForDisplay(selectedTrack.releaseDate),
      }
    : {
        name: "",
        artist: "",
        movieName: "",
        size: "",
        releaseDate: "",
      };

  const playingTrackId = currentTrack
    ? currentTrack.uuid || currentTrack.id
    : null;

  return (
    <div className={`home home--mobile-view-${mobileView}`}>
      {isMobile && (
        <nav className="home__view-switch" aria-label="Music library">
          {[
            { value: "playlist", label: "Discover", icon: <LayoutGrid size={17} aria-hidden="true" /> },
            { value: "track", label: "Tracks", icon: <ListMusic size={17} aria-hidden="true" /> },
          ].map(({ value, label, icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={mobileView === value}
              onClick={() => {
                if (mobileView === value) return;
                const params = new URLSearchParams(searchParams);
                params.set("view", value);
                setSearchParams(params);
              }}
            >
              {icon}
              {label}
            </button>
          ))}
        </nav>
      )}
      <div className="home__grid">
        <aside className="home__sidebar" aria-label="Tracks">
          {showFavorites && !loading && !error && (
            <div className="home__sidebar-header">
              <h3 className="home__sidebar-title">
                <FavoriteIcon filled={true} />
                My Favorites
              </h3>
            </div>
          )}
          {!showFavorites && !loading && !error && (
            <div className="home__sidebar-header home__sidebar-header--tracks">
              <h3 className="home__sidebar-title home__sidebar-title--tracks">
                <MusicIconGradient />
                <span className="home__tracks-heading-text">
                  {selectedAlbum
                    ? selectedAlbumName || searchParams.get("album")
                    : selectedPlaylist
                      ? selectedPlaylist === "Top 10 of the Week"
                        ? "Top 10 Songs of the Week on Beatify"
                        : `Tracks for "${selectedPlaylist}" playlist`
                      : selectedEra
                        ? `Tracks from ${selectedEra}`
                        : selectedTheme
                          ? `Tracks with theme: ${selectedTheme}`
                          : "Tracks"}
                </span>
                <span className="home__tracks-heading-actions">
                  {isLoggedIn && !selectedPlaylist && (
                    <button
                      type="button"
                      className={`home__latest-uploads-btn ${latestUploadsFirst ? "home__latest-uploads-btn--active" : ""}`}
                      onClick={() => setLatestUploadsFirst((v) => !v)}
                      aria-pressed={latestUploadsFirst}
                      title={
                        latestUploadsFirst
                          ? "Restore default order"
                          : "Show newest uploads first"
                      }
                    >
                      Latest uploads
                    </button>
                  )}
                  {(selectedAlbum || selectedPlaylist || selectedEra || selectedTheme) && (
                    <button
                      type="button"
                      className="home__clear-filter-btn"
                      onClick={() => {
                        const p = new URLSearchParams(searchParams);
                        if (p.has("album") && isMobile) p.set("view", "playlist");
                        p.delete("album");
                        p.delete("playlist");
                        p.delete("era");
                        p.delete("theme");
                        setSearchParams(p);
                      }}
                      aria-label="Clear filter"
                    >
                      <ClearIcon />
                    </button>
                  )}
                </span>
              </h3>
            </div>
          )}
          <div className="home__sidebar-content" ref={sidebarContentRef}>
            {loading ? (
              <div className="home__loading">
                <p>Loading music...</p>
              </div>
            ) : error ? (
              <div className="home__error">
                <p>{error}</p>
                <p>Please try again later.</p>
                {/* <button onClick={loadMusicList} className="home__retry-btn">
                  Retry
                </button> */}
              </div>
            ) : filteredMusicList.length === 0 ? (
              <div className="home__empty">
                <p>
                  {showFavorites
                    ? "No favorite tracks found."
                    : "No music tracks found."}
                </p>
                <p className="home__empty-hint">
                  {showFavorites ? (
                    "Add songs to My Favorites by clicking the heart icon!"
                  ) : (
                    <>
                      Can&apos;t find a song?{" "}
                      <button
                        type="button"
                        className="home__request-song-btn"
                        onClick={() => openRequestSong()}
                      >
                        Request a song
                      </button>
                      {" · "}
                      <button
                        type="button"
                        className="home__request-song-btn"
                        onClick={() => openFeedback()}
                      >
                        Send feedback
                      </button>
                      {" · or reach out to "}
                      <a
                        href="mailto:siddhantroy225@gmail.com"
                        className="home__email-link"
                      >
                        siddhantroy225@gmail.com
                      </a>
                    </>
                  )}
                </p>
              </div>
            ) : (
              <>
                {visibleTracks.map((track) => {
                  const trackIdentifier = track.uuid || track.id;
                  const currentTrackId = currentTrack
                    ? currentTrack.uuid || currentTrack.id
                    : null;
                  return (
                    <MusicTrack
                      key={track.id}
                      track={track}
                      onDownloadClick={handleDownloadClick}
                      onFavoriteToggle={handleFavoriteToggle}
                      onTrackClick={handleTrackClick}
                      favorites={favorites}
                      downloads={downloads}
                      isSelected={trackIdentifier === currentTrackId}
                      isPlaying={
                        isPlaying && trackIdentifier === currentTrackId
                      }
                    />
                  );
                })}
                {hasMore && (
                  <div ref={loadMoreRef} className="home__load-more-sentinel" />
                )}
              </>
            )}
          </div>
        </aside>
        {showDiscovery && (
          <section className="home__main" aria-labelledby="discovery-title">
            <div className="home__main-playlist-pane">
              <DiscoveryHero
                key={JSON.stringify(discoveryItems.map(({ type, key }) => [type, key]))}
                items={discoveryItems}
                onExplore={({ type, name }) => {
                  setSearchParams(new URLSearchParams({ view: "track", [type]: name }));
                }}
              />
              <Playlist hasFavorites={favorites.length > 0} />
              <MobileTopTracksSection
                tracks={weeklyTopTracks}
                currentTrackId={playingTrackId}
                isPlaying={isPlaying}
                onTrackClick={handleMobileTopTrackClick}
              />
              <Artists
                inline
                artists={allArtists}
                selectedArtist={selectedArtist}
                searchQuery={searchQuery}
                onArtistClick={handleArtistClick}
              />
              {browseAlbums.length > 0 && (
                <section className="era-scroll" aria-label="Browse albums">
                  <div className="era-scroll__header">
                    <h4 className="era-scroll__title">
                      <Disc3 className="home__albums-icon" size={20} aria-hidden="true" />
                      Albums
                    </h4>
                  </div>
                  <div className="era-scroll__strip-wrap">
                    <div className="era-scroll__strip home__album-strip">
                      {browseAlbums.map((album) => {
                        const { key, name } = album;
                        const cover = getAlbumCover(album);

                        return (
                          <button
                            key={key}
                            type="button"
                            className="home__album-label"
                            aria-pressed={key === selectedAlbum}
                            onClick={() => handleAlbumClick(name)}
                          >
                            <span className="home__album-art" aria-hidden="true">
                              <Disc3 size={32} />
                              {cover && (
                                <img
                                  key={cover}
                                  src={cover}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  onError={({ currentTarget }) => {
                                    currentTarget.hidden = true;
                                  }}
                                />
                              )}
                            </span>
                            <span className="home__album-name">{name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
              <TopListenedArtistsPodium
                selectedArtist={selectedArtist}
                onArtistClick={handleArtistClick}
              />
              {isMobile && (
                <EraScrollSection
                  eras={ERA_ORDER.filter((era) => availableEras.includes(era))}
                  selectedEra={selectedEra}
                  onEraClick={handleEraClick}
                />
              )}
            </div>
          </section>
        )}
        {isMobile && (
          <section className="home__moods" aria-hidden={view !== "moods"}>
            <div className="home__moods-grid">
              {ERA_ORDER.filter((e) => availableEras.includes(e)).map(
                (era, idx) => (
                  <button
                    key={era}
                    type="button"
                    className={`home__moods-rect home__moods-rect--img ${selectedEra === era ? "home__moods-rect--selected" : ""}`}
                    style={{
                      backgroundImage: `linear-gradient(rgba(0,0,0,0.2), rgba(0,0,0,0.2)), url("${MOODS_IMAGES[idx % MOODS_IMAGES.length]}")`,
                    }}
                    onClick={() => {
                      const p = new URLSearchParams(searchParams);
                      if (selectedEra === era) p.delete("era");
                      else p.set("era", era);
                      p.delete("album");
                      p.set("view", "track");
                      setSearchParams(p);
                    }}
                  >
                    {era}
                  </button>
                ),
              )}
              {availableThemes.map((theme, idx) => {
                const eraCount = ERA_ORDER.filter((e) =>
                  availableEras.includes(e),
                ).length;
                const imgIdx = eraCount + idx;
                return (
                  <button
                    key={theme}
                    type="button"
                    className={`home__moods-rect home__moods-rect--img ${selectedTheme === theme ? "home__moods-rect--selected" : ""}`}
                    style={{
                      backgroundImage: `linear-gradient(rgba(0,0,0,0.2), rgba(0,0,0,0.2)), url("${MOODS_IMAGES[imgIdx % MOODS_IMAGES.length]}")`,
                    }}
                    onClick={() => {
                      const p = new URLSearchParams(searchParams);
                      if (selectedTheme === theme) p.delete("theme");
                      else p.set("theme", theme);
                      p.delete("album");
                      p.set("view", "track");
                      setSearchParams(p);
                    }}
                    title={theme}
                  >
                    {theme}
                  </button>
                );
              })}
            </div>
          </section>
        )}
        <aside className="home__era" aria-label="Moods">
          <div className="home__era-header">
            <h4 className="home__era-title">
              <MoodsIconGradient />
              Moods
            </h4>
          </div>
          <div className="home__era-content">
            {availableEras.length === 0 ? (
              <p className="home__era-empty">No era data from tracks</p>
            ) : (
              availableEras.map((era) => (
                <button
                  key={era}
                  type="button"
                  className={`home__era-badge home__era-badge--${era.replace(/\s/g, "")} ${selectedEra === era ? "home__era-badge--selected" : ""}`}
                  aria-pressed={selectedEra === era}
                  onClick={() => handleEraClick(era)}
                >
                  {era}
                </button>
              ))
            )}
            {availableThemes.length > 0 && (
              <div className="home__era-themes">
                {availableThemes.map((theme, idx) => {
                  const isLong = theme.length > 20;
                  const colorClass = `home__era-theme-badge--c${idx % 10}`;
                  return (
                    <button
                      key={theme}
                      type="button"
                      className={`home__era-theme-badge ${colorClass} ${selectedTheme === theme ? "home__era-theme-badge--selected" : ""} ${isLong ? "home__era-theme-badge--scroll" : ""}`}
                      aria-pressed={selectedTheme === theme}
                      onClick={() => handleThemeClick(theme)}
                      title={theme}
                    >
                      <span className="home__era-theme-badge-inner">
                        <span className="home__era-theme-badge-text">
                          {theme}
                        </span>
                        {isLong && (
                          <span className="home__era-theme-badge-text home__era-theme-badge-text--duplicate">
                            {theme}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      <DownloadModal
        isOpen={isDownloadModalOpen}
        onClose={handleCloseModal}
        songName={selectedTrackData.name}
        artistName={selectedTrackData.artist}
        movieName={selectedTrackData.movieName}
        fileSize={selectedTrackData.size}
        releaseDate={selectedTrackData.releaseDate}
        onDownload={handleDownload}
      />
    </div>
  );
};

export default Home;
