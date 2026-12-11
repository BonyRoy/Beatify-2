import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import {
  subscribeToTrackPlayCounts,
  incrementTrackPlayCount as incrementTrackPlayCountService,
} from "../services/trackPlayCountsService";

import { getPlayCountWeek } from "../utils/playCountWeek";

const TrackPlayCountsContext = createContext();
const EMPTY_COUNTS = {};

export const useTrackPlayCounts = () => {
  const ctx = useContext(TrackPlayCountsContext);
  if (!ctx)
    throw new Error(
      "useTrackPlayCounts must be used within TrackPlayCountsProvider",
    );
  return ctx;
};

export const TrackPlayCountsProvider = ({ children }) => {
  const [week, setWeek] = useState(getPlayCountWeek);
  const [snapshot, setSnapshot] = useState(null);
  const counts = snapshot?.weekId === week.id ? snapshot.counts : EMPTY_COUNTS;

  const syncWeek = useCallback((currentWeek) => {
    setWeek((previous) =>
      previous.id === currentWeek.id ? previous : currentWeek,
    );
  }, []);

  useEffect(() => {
    let timer;
    const scheduleCheck = (endsAt) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(checkWeek, Math.max(0, endsAt - Date.now()));
    };
    const checkWeek = () => {
      const currentWeek = getPlayCountWeek();
      syncWeek(currentWeek);
      scheduleCheck(currentWeek.endsAt);
    };
    scheduleCheck(week.endsAt);
    document.addEventListener("visibilitychange", checkWeek);
    window.addEventListener("focus", checkWeek);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkWeek);
      window.removeEventListener("focus", checkWeek);
    };
  }, [syncWeek, week]);

  useEffect(() => subscribeToTrackPlayCounts(
    week.id,
    (counts) => setSnapshot({ weekId: week.id, counts }),
    (error) => console.warn("Failed to load weekly play counts:", error),
  ), [week.id]);

  const getPlayCount = useCallback(
    (trackUuid) => counts[trackUuid] ?? 0,
    [counts],
  );

  const incrementPlayCount = useCallback((track) => {
    const uuid = track?.uuid || track?.id;
    if (!uuid) return;

    const currentWeek = getPlayCountWeek();
    syncWeek(currentWeek);
    incrementTrackPlayCountService(uuid, currentWeek.id).catch((error) => {
      console.warn("Failed to increment weekly play count:", error);
    });
  }, [syncWeek]);

  return (
    <TrackPlayCountsContext.Provider
      value={{
        getPlayCount,
        incrementPlayCount,
        counts,
      }}
    >
      {children}
    </TrackPlayCountsContext.Provider>
  );
};
