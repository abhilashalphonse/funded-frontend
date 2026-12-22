import { ACCOUNT_SIZE_CONFIG, RULE_BOUNDS } from './challengeRules.js';

export const orderLimits = {
  maxOpenPositions: 10, maxPositionsPerSymbol: 3,
  maxPendingOrders: 10, maxPendingOrdersPerSymbol: 3,
};

// Standard Challenge and Master accounts only. Instant has a separate trailing floor.
export function challengeFloors({ step, size, opening, dailyLoss, maxLoss }) {
  const limits = ACCOUNT_SIZE_CONFIG[step];
  const initial = Number(size);
  const equity = Number(opening);
  if (!limits || !Number.isInteger(initial) || initial < limits.min || initial > limits.max
    || (initial - limits.min) % limits.step !== 0) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(opening)) || !(equity > 0)
    || !Number.isSafeInteger(Math.round(equity * 100))) return null;
  for (const [field, value] of Object.entries({ dailyLoss, maxLoss })) {
    const { min, max, increment } = RULE_BOUNDS[field];
    if (!Number.isInteger(value) || value < min || value > max || (value - min) % increment) return null;
  }
  if (dailyLoss > maxLoss) return null;
  const daily = (Math.round(equity * 100) - initial * dailyLoss) / 100;
  const maximum = initial * (100 - maxLoss) / 100;
  return { daily, maximum, threshold: Math.max(daily, maximum) };
}
