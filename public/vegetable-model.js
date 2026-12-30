export function priceForWeight(pricePerKg, grams) {
  return Math.round(pricePerKg * grams / 1000);
}

export function comparePrice({ pricePerKg, normalRatio, grams, shelfPrice }) {
  const average = priceForWeight(pricePerKg, grams);
  const usual = normalRatio > 0 ? priceForWeight(pricePerKg / normalRatio, grams) : null;
  const difference = shelfPrice - average;
  const similar = Math.abs(difference) * 20 <= average;
  const direction = similar ? 'similar' : difference < 0 ? 'lower' : 'higher';
  return { average, usual, difference, direction };
}
