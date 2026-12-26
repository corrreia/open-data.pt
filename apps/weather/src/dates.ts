/** The dates in a list of forecasts from today on, oldest first. */
export function datesFrom(dates: readonly string[], today: string): string[] {
  return [...new Set(dates)].filter((date) => date >= today).toSorted();
}
