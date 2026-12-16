export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
) {
  const earthRadiusKm = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latDifference = toRadians(lat2 - lat1);
  const lngDifference = toRadians(lng2 - lng1);
  const latA = toRadians(lat1);
  const latB = toRadians(lat2);

  const a =
    Math.sin(latDifference / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(lngDifference / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function trustBadge(trustScore: number): "Gold" | "Silver" | "New" {
  if (trustScore >= 85) return "Gold";
  if (trustScore >= 70) return "Silver";
  return "New";
}

export function normalizeSkill(value: string) {
  return value.toLowerCase().replace(/[\s_-]+/g, "");
}
