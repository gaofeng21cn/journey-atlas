#!/usr/bin/env node
/**
 * Read-only external trajectory & photo-cluster candidate importer for Journey Atlas.
 * Produces `journey-atlas.import-candidates.v1` bundles with strict evidence provenance
 * (`待复核`) without auto-mutating canonical `data/source/*.csv` files.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CANDIDATE_SCHEMA = 'journey-atlas.import-candidates.v1';
export const SUPPORTED_FORMATS = ['flighty-csv', 'apple-photos-json', 'cn-rail-air-json'];

function shortId(prefix, seed) {
  const digest = createHash('sha256').update(String(seed)).digest('hex').slice(0, 12);
  return `${prefix}-${digest}`;
}

function parseCsvLines(raw) {
  const lines = String(raw || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const splitRow = row => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i += 1) {
      const ch = row[i];
      if (ch === '"') {
        if (inQuotes && row[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };
  const headers = splitRow(lines[0]).map(h => h.toLowerCase().replace(/\s+/g, '_'));
  return lines.slice(1).map((line, idx) => {
    const vals = splitRow(line);
    const rec = { _row: idx + 2 };
    headers.forEach((h, i) => {
      rec[h] = vals[i] ?? '';
    });
    return rec;
  });
}

function parseFlightyCsv(raw, sourceLabel) {
  const rows = parseCsvLines(raw);
  const flights = [];
  const placeMap = new Map();

  for (const row of rows) {
    const date = (row.date || row.flight_date || row.departure_date || '').slice(0, 10);
    const from = (row.from || row.origin || row.dep_airport || '').toUpperCase();
    const to = (row.to || row.destination || row.arr_airport || '').toUpperCase();
    const airline = row.airline || '';
    const number = row.flight || row.flight_number || '';
    const flightCode = `${airline}${number}`.trim() || 'UNKNOWN';
    if (!date || !from || !to) continue;

    const evidenceRef = `external:flighty-csv:${sourceLabel}#L${row._row}`;
    const segId = shortId('CAND-FLT', `${date}:${flightCode}:${from}:${to}:${row._row}`);
    flights.push({
      candidate_id: segId,
      mode: '航空',
      date,
      flight_code: flightCode,
      origin_iata: from,
      destination_iata: to,
      canceled: String(row.canceled || row.cancelled || '').toLowerCase() === 'true',
      verification_status: '待复核',
      evidence_ref: evidenceRef,
      note: 'Flighty CSV 候选航段：仅作为航班线索导入，机场中转与地面城市到访需独立核定',
    });

    for (const code of [from, to]) {
      if (!placeMap.has(code)) {
        placeMap.set(code, {
          地点编号: `CAND-IATA-${code}`,
          '城市/地点': code,
          节点级别: '交通枢纽候选',
          最早线索日: date,
          最晚线索日: date,
          核定结论: '待复核',
          核定方式: '外部导入预审',
          证据引用: evidenceRef,
        });
      } else {
        const existing = placeMap.get(code);
        if (date < existing.最早线索日) existing.最早线索日 = date;
        if (date > existing.最晚线索日) existing.最晚线索日 = date;
      }
    }
  }

  return {
    flights,
    ground: [],
    regionPlaces: [...placeMap.values()],
    visits: [],
  };
}

function parseApplePhotosJson(raw, sourceLabel) {
  const parsed = JSON.parse(raw);
  const items = Array.isArray(parsed) ? parsed : (parsed.moments || parsed.clusters || []);
  const sorted = [...items]
    .filter(item => item && item.date && (item.city || (item.latitude != null && item.longitude != null)))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const placeMap = new Map();
  const visits = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    const date = String(item.date).slice(0, 10);
    const city = String(item.city || `GPS(${Number(item.latitude).toFixed(3)},${Number(item.longitude).toFixed(3)})`).trim();
    const countryCode = String(item.country_code || item.countryCode || 'UN').toUpperCase();
    const countryName = String(item.country || countryCode);
    const placeKey = `${countryCode}:${city}`;
    const placeId = shortId('CAND-PLC', placeKey);
    const evidenceRef = `external:apple-photos-json:${sourceLabel}#${i + 1}`;

    if (!placeMap.has(placeKey)) {
      placeMap.set(placeKey, {
        地点编号: placeId,
        国家地区: countryName,
        国家代码: countryCode,
        '城市/地点': city,
        到访状态: '候选待核',
        最早线索日: date,
        最晚线索日: date,
        代表纬度: item.latitude != null ? Number(item.latitude).toFixed(4) : '',
        代表经度: item.longitude != null ? Number(item.longitude).toFixed(4) : '',
        节点级别: '城市/城镇',
        核定结论: '待复核',
        核定方式: '相册时空聚类预审',
        证据引用: evidenceRef,
      });
    } else {
      const existing = placeMap.get(placeKey);
      if (date < existing.最早线索日) existing.最早线索日 = date;
      if (date > existing.最晚线索日) existing.最晚线索日 = date;
    }

    const prev = visits[visits.length - 1];
    if (prev && prev.地点编号 === placeId && prev._lastDate >= date) {
      prev.结束日期 = date > prev.结束日期 ? date : prev.结束日期;
      prev.photo_count += Number(item.photo_count || 1);
    } else {
      visits.push({
        到访编号: shortId('CAND-V', `${placeId}:${date}:${i}`),
        地点编号: placeId,
        开始日期: date,
        结束日期: date,
        时间精度: '日',
        活动性质: '地面到访候选',
        接续核定: '待还原',
        核定方式: '相册时空聚类预审',
        证据引用: evidenceRef,
        photo_count: Number(item.photo_count || 1),
        _lastDate: date,
      });
    }
  }

  return {
    flights: [],
    ground: [],
    regionPlaces: [...placeMap.values()],
    visits: visits.map(({ _lastDate, ...rest }) => rest),
  };
}

function parseCnRailAirJson(raw, sourceLabel) {
  const parsed = JSON.parse(raw);
  const trips = Array.isArray(parsed) ? parsed : (parsed.trips || parsed.tickets || []);
  const flights = [];
  const ground = [];
  const placeMap = new Map();

  trips.forEach((trip, idx) => {
    if (!trip || !trip.date || !trip.from || !trip.to) return;
    const date = String(trip.date).slice(0, 10);
    const from = String(trip.from).trim();
    const to = String(trip.to).trim();
    const code = String(trip.code || trip.train_no || trip.flight_no || '').trim();
    const modeRaw = String(trip.mode || '').toLowerCase();
    const isAir = modeRaw === 'air' || modeRaw === 'flight' || (/^[A-Z0-9]{2}\d{3,4}$/i.test(code) && !/^[GDCTZKYSL]\d+/i.test(code));
    const evidenceRef = `external:cn-rail-air-json:${sourceLabel}#${idx + 1}`;

    const fromId = shortId('CAND-STN', from);
    const toId = shortId('CAND-STN', to);
    for (const [id, label] of [[fromId, from], [toId, to]]) {
      if (!placeMap.has(id)) {
        placeMap.set(id, {
          地点编号: id,
          国家地区: String(trip.country || '中国'),
          国家代码: String(trip.country_code || 'CN'),
          '城市/地点': label,
          最早线索日: date,
          最晚线索日: date,
          核定结论: '待复核',
          核定方式: '票据行程单预审',
          证据引用: evidenceRef,
        });
      }
    }

    if (isAir) {
      flights.push({
        candidate_id: shortId('CAND-FLT', `${date}:${code}:${from}:${to}:${idx}`),
        mode: '航空',
        date,
        flight_code: code || 'UNKNOWN',
        origin_label: from,
        destination_label: to,
        verification_status: '待复核',
        evidence_ref: evidenceRef,
      });
    } else {
      ground.push({
        交通编号: shortId('CAND-GND', `${date}:${code}:${from}:${to}:${idx}`),
        日期或区间: date,
        开始日期: date,
        结束日期: date,
        时间精度: '日',
        交通方式: '铁路',
        班次或编号: code,
        地点编号序列: `${fromId}；${toId}`,
        交通时长分钟: trip.duration_minutes != null ? String(trip.duration_minutes) : '',
        核定结论: '待复核',
        核定方式: '票据行程单预审',
        证据引用: evidenceRef,
      });
    }
  });

  return {
    flights,
    ground,
    regionPlaces: [...placeMap.values()],
    visits: [],
  };
}

export function convertExternalPayload({ format, content, sourceLabel = 'inline' }) {
  if (!SUPPORTED_FORMATS.includes(format)) {
    throw new Error(`Unsupported external import format: ${format}. Expected one of: ${SUPPORTED_FORMATS.join(', ')}`);
  }
  const parsed = format === 'flighty-csv'
    ? parseFlightyCsv(content, sourceLabel)
    : format === 'apple-photos-json'
      ? parseApplePhotosJson(content, sourceLabel)
      : parseCnRailAirJson(content, sourceLabel);

  return {
    schema_version: CANDIDATE_SCHEMA,
    format,
    source_label: sourceLabel,
    requires_human_verification: true,
    counts: {
      flights: parsed.flights.length,
      ground: parsed.ground.length,
      region_places: parsed.regionPlaces.length,
      visits: parsed.visits.length,
    },
    candidates: parsed,
  };
}

export async function importExternalFile({ format, inputPath, outputPath = null }) {
  const raw = await readFile(inputPath, 'utf8');
  const bundle = convertExternalPayload({
    format,
    content: raw,
    sourceLabel: basename(inputPath),
  });
  if (outputPath) {
    await writeFile(outputPath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
  }
  return bundle;
}

async function cli(argv = process.argv.slice(2)) {
  const getOpt = flag => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : null;
  };
  const format = getOpt('--format');
  const inputPath = getOpt('--input');
  const outputPath = getOpt('--output');
  if (!format || !inputPath) {
    throw new Error(`Usage: import-external --format <${SUPPORTED_FORMATS.join('|')}> --input <file> [--output <candidate-bundle.json>]`);
  }
  const bundle = await importExternalFile({ format, inputPath, outputPath });
  process.stdout.write(JSON.stringify(bundle, null, 2) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  cli().catch(err => {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 1;
  });
}
