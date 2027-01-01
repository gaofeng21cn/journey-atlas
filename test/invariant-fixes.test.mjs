import assert from 'node:assert/strict';
import test from 'node:test';
import {reconstructCity} from '../plugins/travel-passport/scripts/reconstruct-city.mjs';
import {localEpoch} from '../plugins/travel-passport/scripts/flight-time.mjs';
import {reconcileMobility} from '../plugins/travel-passport/scripts/global-mobility.mjs';

test('photoStops filters non-finite and missing timestamps before sorting', () => {
  const mk = (extra) => ({
    config: {id: 't', name: 'Test', country: 'Test', unitId: 'T', timeZone: 'UTC'},
    geometry: {type: 'FeatureCollection', features: []},
    evidence: {
      photoPoints: [
        {uuid: 'a', time: 3500, lon: 121.0, lat: 31.0},
        ...extra,
        {uuid: 'c', time: 0, lon: 121.0, lat: 31.0},
        {uuid: 'd', time: 7000, lon: 121.0, lat: 31.0},
      ],
    },
  });
  const clean = reconstructCity(mk([]));
  const withNan = reconstructCity(mk([{uuid: 'b', time: Number.NaN, lon: 121.0, lat: 31.0}]));
  const withMissing = reconstructCity(mk([{uuid: 'b', lon: 121.0, lat: 31.0}]));
  assert.equal(clean.stationary.length, 1);
  assert.equal(withNan.stationary.length, 1);
  assert.equal(withMissing.stationary.length, 1);
  assert.equal(withNan.stationary[0].start, 0);
  assert.equal(withNan.stationary[0].end, 7000);
});

test('reconstructCity handles overlapping GPS tracks without zero-duration impossible-speed conflicts', () => {
  const baseTrack = (id, t0, t1, t2) => ({
    id,
    date: '2026-05-01',
    points: [[121.47, 31.23], [121.475, 31.235], [121.48, 31.24]],
    sampleTimes: [t0, t1, t2],
    sampleAccuracies: [10, 10, 10],
  });
  const sameStart = reconstructCity({
    config: {id: 'sh', name: 'Shanghai', country: '中国', unitId: 'CN-SH', timeZone: 'Asia/Shanghai'},
    geometry: {type: 'FeatureCollection', features: []},
    evidence: {
      tracks: [baseTrack('g1', 0, 150, 300), baseTrack('g2', 0, 100, 200)],
    },
  });
  assert.equal(sameStart.conflicts.filter((c) => c.kind === 'impossible-speed').length, 0);
  assert.ok(sameStart.dispositions.length >= 1);

  const partial = reconstructCity({
    config: {id: 'sh', name: 'Shanghai', country: '中国', unitId: 'CN-SH', timeZone: 'Asia/Shanghai'},
    geometry: {type: 'FeatureCollection', features: []},
    evidence: {
      tracks: [baseTrack('g1', 0, 150, 300), baseTrack('g2', 100, 250, 400)],
    },
  });
  assert.equal(partial.conflicts.filter((c) => c.kind === 'impossible-speed').length, 0);
});

test('localEpoch rejects invalid calendar dates, out-of-range times, and DST gaps', () => {
  assert.equal(localEpoch('2026-02-30', '12:00', 'UTC'), null);
  assert.equal(localEpoch('2026-01-01', '24:75', 'UTC'), null);
  assert.equal(localEpoch('2026-03-08', '02:30', 'America/New_York'), null);
  assert.equal(localEpoch('2026-03-08', '03:30', 'America/New_York'), Date.UTC(2026, 2, 8, 7, 30) / 1000);
});

test('reconcileMobility matches trans-antimeridian non-flight corridor segment', () => {
  const res = reconcileMobility(
    [{id: 'ferry1', mode: '轮渡', startDate: '2026-05-01', endDate: '2026-05-01', points: [[35, 179], [35, -179]], km: 182.17}],
    {
      nodes: [
        {id: 'n1', lat: 35, lon: 179},
        {id: 'n2', lat: 35, lon: 180},
      ],
      moves: [
        {id: 'm1', tripId: 't1', date: '2026-05-01', start: 0, end: 3600, fromNodeId: 'n1', toNodeId: 'n2', path: [[179, 35], [180, 35]], km: 91, travelMinutes: 60},
      ],
      visits: [],
      conflicts: [],
      dispositions: [],
      summary: {},
    },
  );
  assert.equal(res.summary.coveredMoves, 1);
  assert.equal(res.summary.additionalMoves, 0);
  assert.equal(res.ownership.length, 1);
});
