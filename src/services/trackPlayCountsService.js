import { doc, increment, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../firebase/config";
import { getPlayCountWeek } from "../utils/playCountWeek";

function weekRef(weekId) {
  return doc(db, "trackPlayCounts", `week-${weekId}`);
}

export function subscribeToTrackPlayCounts(weekId, onCounts, onError) {
  return onSnapshot(
    weekRef(weekId),
    (snapshot) => onCounts(snapshot.data()?.counts ?? {}),
    onError,
  );
}

export function incrementTrackPlayCount(trackUuid, weekId = getPlayCountWeek().id) {
  return setDoc(
    weekRef(weekId),
    { counts: { [trackUuid]: increment(1) } },
    { merge: true },
  );
}

export function clearAllCounts() {
  return setDoc(weekRef(getPlayCountWeek().id), { counts: {} });
}
