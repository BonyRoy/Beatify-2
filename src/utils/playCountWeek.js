const DAY_MS = 24 * 60 * 60 * 1000;
const INDIA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

// Use one shared calendar week for listeners in every time zone.
export function getPlayCountWeek(now = Date.now()) {
  const monday = new Date(now + INDIA_OFFSET_MS);
  const daysSinceMonday = (monday.getUTCDay() + 6) % 7;
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);

  return {
    id: monday.toISOString().slice(0, 10),
    endsAt: monday.getTime() - INDIA_OFFSET_MS + 7 * DAY_MS,
  };
}
