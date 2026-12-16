export function getTrustBadge(trustScore: number): "Gold" | "Silver" | "New" {
  if (trustScore >= 85) return "Gold";
  if (trustScore >= 70) return "Silver";
  return "New";
}

export function calculateTrustBreakdown({
  rating,
  avgResponseMins,
  repeatCustomerPct,
  followupSuccessPct,
}: {
  rating: number;
  avgResponseMins: number;
  repeatCustomerPct: number;
  followupSuccessPct: number;
}) {
  const ratingScore = Math.max(0, Math.min((rating / 5) * 100, 100));
  const responseScore = Math.max(
    0,
    100 - (Math.max(avgResponseMins, 0) / 120) * 100
  );
  const repeatScore = Math.max(0, Math.min(repeatCustomerPct, 100));
  const followupScore = Math.max(0, Math.min(followupSuccessPct, 100));

  const ratingContribution = Math.round(ratingScore * 0.4 * 10) / 10;
  const responseContribution = Math.round(responseScore * 0.2 * 10) / 10;
  const repeatContribution = Math.round(repeatScore * 0.2 * 10) / 10;
  const followupContribution = Math.round(followupScore * 0.2 * 10) / 10;

  const totalScore = Math.round(
    ratingScore * 0.4 +
      responseScore * 0.2 +
      repeatScore * 0.2 +
      followupScore * 0.2
  );

  return {
    totalScore,
    badge: getTrustBadge(totalScore),
    ratingScore: Math.round(ratingScore),
    responseScore: Math.round(responseScore),
    repeatScore: Math.round(repeatScore),
    followupScore: Math.round(followupScore),
    ratingContribution,
    responseContribution,
    repeatContribution,
    followupContribution,
  };
}

export function calculateTrustScore(input: {
  rating: number;
  avgResponseMins: number;
  repeatCustomerPct: number;
  followupSuccessPct: number;
}) {
  return calculateTrustBreakdown(input).totalScore;
}
