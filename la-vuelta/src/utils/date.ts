// Date parsing utility for La Vuelta
export function parseDate(dateStr: string): Date | null {
  // Handles formats like 'SAT 08/23/2025'
  const parts = dateStr.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!parts) return null;
  const [_, month, day, year] = parts;
  return new Date(Number(year), Number(month) - 1, Number(day));
}
