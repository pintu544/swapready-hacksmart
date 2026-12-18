import test from 'node:test';
import assert from 'node:assert/strict';
import { seedStations, forecast, rebalance, reserve, swapPack, completeCharging, startCharging, RESERVE_FLOOR, DONOR_RESERVE_FLOOR } from '../lib/model.mjs';

test('forecast includes charging packs completing within two hours', () => {
  const station = { ...seedStations[0], charged: 2, charging: 3, chargeEta: 20, swaps: 0 };
  const withCharge = forecast(station);
  const withoutCharge = forecast({ ...station, chargeEta: 121 });
  assert.equal(withCharge.chargingWithinTwoHours, 3);
  assert.ok(withCharge.projected > withoutCharge.projected);
  assert.ok(withCharge.minutesToEmpty > withoutCharge.minutesToEmpty);
});

test('risk labels agree with the two-hour projected stock thresholds', () => {
  for (const station of seedStations) {
    const result = forecast(station);
    assert.ok(result.projected >= 0);
    assert.equal(result.risk, result.projected <= 1 ? 'High' : result.projected <= 3 ? 'Medium' : 'Low');
  }
});

test('peak surge raises demand', () => {
  assert.ok(forecast(seedStations[0], { peak: true }).hourly > forecast(seedStations[0]).hourly);
});

test('seed network produces real transfers and donor surplus is consumed', () => {
  const actions = rebalance(seedStations);
  const transfers = actions.filter(action => action.from);
  assert.ok(transfers.length > 0);
  for (const donor of new Set(transfers.map(action => action.from))) {
    const donorStation = seedStations.find(station => station.name === donor);
    const availableSurplus = Math.max(0, forecast(donorStation).projected - DONOR_RESERVE_FLOOR);
    assert.ok(transfers.filter(action => action.from === donor).reduce((sum, action) => sum + action.packs, 0) <= availableSurplus);
  }
  assert.equal(transfers.find(action => action.from === 'Station B').packs, 2);
  assert.ok(transfers.some(action => action.from === 'Station B' && action.packs === 1));
});

test('reserve floor allows a final available pack to be held', () => {
  assert.equal(RESERVE_FLOOR, 0);
  const station = { ...seedStations[0], charged: 1 };
  const result = reserve([station], station.id);
  assert.equal(result.status, 'held');
  assert.equal(result.stationId, station.id);
});

test('redirect computes distance from the requested station and creates an alternative hold', () => {
  const [origin, alternative] = seedStations.slice(0, 2);
  const stations = [
    { ...origin, charged: 0 },
    { ...alternative, charged: 1, x: 3, y: 4 },
  ];
  const result = reserve(stations, origin.id);
  assert.equal(result.status, 'redirect');
  assert.equal(result.stationId, alternative.id);
  assert.equal(result.distance, 5);
  assert.equal(result.expiresIn, 10);
  assert.match(result.token, /^SR-2-/);
  assert.equal(reserve(stations, origin.id, { [alternative.id]: 1 }).status, 'unavailable');
});

test('redirect avoids a high-risk alternative when a safer ready station exists', () => {
  const [origin, risky, safe] = seedStations.slice(0, 3);
  const stations = [
    { ...origin, charged: 0 },
    { ...risky, charged: 1, swaps: 100 },
    { ...safe, charged: 4, swaps: 0 },
  ];
  assert.equal(reserve(stations, origin.id).stationId, safe.id);
});

test('inventory helpers never decrement unavailable charged or charging packs', () => {
  const empty = { ...seedStations[0], charged: 0, charging: 0, depleted: 0 };
  assert.deepEqual(swapPack(empty), empty);
  assert.deepEqual(swapPack({ ...empty, charged: 1 }, 1), { ...empty, charged: 1 });
  assert.deepEqual(completeCharging(empty), empty);
  assert.deepEqual(startCharging(empty), empty);
  const charged = completeCharging({ ...empty, charging: 1, chargeEta: 35 });
  assert.equal(charged.charged, 1);
  assert.equal(charged.charging, 0);
  const started = startCharging({ ...empty, depleted: 1 });
  assert.equal(started.depleted, 0);
  assert.equal(started.charging, 1);
});
