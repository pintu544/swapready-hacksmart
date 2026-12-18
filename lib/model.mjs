export const RESERVE_FLOOR = 0;
export const DONOR_RESERVE_FLOOR = 2;
export const CHARGE_DURATION_MINUTES = 35;
export const HOLD_DURATION_MINUTES = 10;

// Synthetic x/y positions are kilometres on a local demo grid, not live coordinates.
export const seedStations = [
  ['Station A', 4, 3, 7, 18, 2.4, 0, 0, 25],
  ['Station B', 9, 2, 3, 9, 1.8, 1.5, 0.4, 35],
  ['Station C', 3, 4, 5, 16, 3.1, 2.3, 1.1, 45],
  ['Station D', 8, 1, 2, 8, 2.2, 0.8, 2.1, 25],
  ['Station E', 5, 3, 4, 13, 4.4, -1.1, 1.5, 35],
  ['Station F', 2, 4, 6, 20, 5.2, 3.5, 2.2, 55],
  ['Station G', 7, 2, 3, 10, 3.7, -2.2, 0.7, 35],
  ['Station H', 4, 2, 4, 14, 6.1, 4.2, -1.4, 45],
].map(([name, charged, charging, depleted, swaps, distance, x, y, chargeEta], i) => ({ id: i + 1, name, charged, charging, depleted, swaps, distance, x, y, chargeEta }));

function chargeCountAvailable(station, minutes) {
  return station.chargeEta <= minutes ? Math.max(0, station.charging) : 0;
}

export function forecast(station, { peak = false, hour = 18 } = {}) {
  const hourly = station.swaps / 6 + (hour >= 17 && hour <= 20 ? 1.5 : 0.5) + (peak ? 2 : 0);
  const completions = chargeCountAvailable(station, 120);
  const projected = Math.max(0, Math.floor(station.charged + completions - hourly * 2));

  // Simulate demand continuously and add charging packs when their ETA is reached.
  let stock = station.charged;
  let minutesToEmpty = Infinity;
  const ratePerMinute = hourly / 60;
  const eta = Math.max(0, station.chargeEta);
  if (ratePerMinute > 0) {
    const stockAtEta = stock - ratePerMinute * eta;
    if (stockAtEta <= 0) minutesToEmpty = Math.max(0, Math.floor(stock / ratePerMinute));
    else if (completions > 0) {
      stock = stockAtEta + completions;
      minutesToEmpty = Math.floor(eta + stock / ratePerMinute);
    } else minutesToEmpty = Math.floor(stock / ratePerMinute);
  }
  const risk = projected <= 1 ? 'High' : projected <= 3 ? 'Medium' : 'Low';
  return { hourly: Math.round(hourly * 10) / 10, projected, minutesToEmpty, risk, chargingWithinTwoHours: completions };
}

export function rebalance(stations, peak = false) {
  const needs = stations.map(s => ({ ...s, ...forecast(s, { peak }) }))
    .filter(s => s.projected <= 1)
    .sort((a, b) => a.projected - b.projected);
  // Track remaining surplus so one donor cannot be recommended repeatedly.
  const donors = stations.map(s => ({ ...s, ...forecast(s, { peak }) }))
    .map(s => ({ ...s, surplus: Math.max(0, s.projected - DONOR_RESERVE_FLOOR) }))
    .filter(s => s.surplus > 0)
    .sort((a, b) => b.surplus - a.surplus);

  const actions = [];
  for (const need of needs) {
    const donor = donors.find(d => d.id !== need.id && d.surplus > 0);
    if (!donor) {
      actions.push({ to: need.name, hold: true, reason: `${need.projected} projected charged packs in 2h` });
      continue;
    }
    const packs = Math.min(2, donor.surplus);
    donor.surplus -= packs;
    actions.push({ from: donor.name, to: need.name, packs, reason: `${need.projected} projected charged packs in 2h; ${donor.surplus} donor surplus remains` });
  }
  return actions;
}

export function reserve(stations, stationId, holds = {}, { peak = false } = {}) {
  const station = stations.find(s => s.id === Number(stationId));
  if (!station) return { status: 'missing' };
  const available = Math.max(0, station.charged - (holds[station.id] || 0));
  if (available > RESERVE_FLOOR) return createHold(station);

  const alternatives = stations.filter(s => s.id !== station.id && Math.max(0, s.charged - (holds[s.id] || 0)) > RESERVE_FLOOR)
    .map(s => ({ ...s, redirectDistance: Math.hypot(s.x - station.x, s.y - station.y) }))
    .sort((a, b) => a.redirectDistance - b.redirectDistance);
  // Prefer an alternative that is not projected high risk, while still allowing a
  // high-risk station if it is the only station with a ready pack.
  const rankedAlternative = alternatives.find(s => forecast(s, { peak }).risk !== 'High') || alternatives[0];
  if (!rankedAlternative) return { status: 'unavailable' };
  const hold = createHold(rankedAlternative);
  return {
    status: 'redirect',
    station: rankedAlternative.name,
    stationId: rankedAlternative.id,
    distance: Math.round(rankedAlternative.redirectDistance * 10) / 10,
    eta: Math.round(rankedAlternative.redirectDistance * 3 + 4),
    token: hold.token,
    expiresIn: hold.expiresIn,
  };
}

function createHold(station) {
  return { status: 'held', station: station.name, stationId: station.id, token: `SR-${station.id}-${Date.now().toString(36).toUpperCase()}`, expiresIn: HOLD_DURATION_MINUTES };
}

export function swapPack(station, held = 0) {
  const available = Math.max(0, station.charged - held);
  if (available === 0) return station;
  return { ...station, charged: available - 1, depleted: Math.max(0, station.depleted) + 1, swaps: Math.max(0, station.swaps) + 1 };
}

export function completeCharging(station) {
  if (station.charging <= 0) return station;
  return { ...station, charged: Math.max(0, station.charged) + 1, charging: station.charging - 1, chargeEta: station.charging > 1 ? station.chargeEta : 0 };
}

export function startCharging(station) {
  if (station.depleted <= 0) return station;
  return {
    ...station,
    depleted: station.depleted - 1,
    charging: Math.max(0, station.charging) + 1,
    chargeEta: station.charging > 0 ? Math.min(station.chargeEta, CHARGE_DURATION_MINUTES) : CHARGE_DURATION_MINUTES,
  };
}
