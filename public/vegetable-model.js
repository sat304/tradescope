export const day = 86_400_000;

function closestReading(points, targetDate) {
  return points
    .filter(({ price }) => price !== null)
    .map((record) => ({ record, distance: Math.abs(Date.parse(record.date) - targetDate) }))
    .filter(({ distance }) => distance <= 7 * day)
    .sort((a, b) => a.distance - b.distance)[0]?.record;
}

export function recentTrend(weeks, index) {
  const end = Date.parse(weeks.at(-1).date);
  const start = end - 91 * day;
  const dates = weeks.filter(({ date }) => Date.parse(date) >= start);
  const points = dates.map(({ date, prices }) => ({ date, price: prices[index] }));
  const observed = points.filter(({ price }) => price !== null);
  const latest = observed.at(-1);
  if (!latest) return { points };

  const targetDate = Date.parse(latest.date) - 28 * day;
  const previous = closestReading(points, targetDate);
  return { start, end, points, latest, previous };
}

export function compareLastYear(weeks, index) {
  const latest = weeks.at(-1);
  const current = { date: latest.date, price: latest.prices[index] };
  if (current.price === null) return { current };

  const date = new Date(current.date);
  const year = date.getUTCFullYear() - 1;
  const month = date.getUTCMonth();
  const monthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const targetDate = Date.UTC(year, month, Math.min(date.getUTCDate(), monthEnd));
  const sameYear = weeks.filter(({ date: week }) => week.startsWith(`${year}-`));
  const previous = closestReading(sameYear.map(({ date: week, prices }) => ({
    date: week,
    price: prices[index],
  })), targetDate);
  return { current, previous };
}
