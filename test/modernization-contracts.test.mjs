import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  CANDIDATE_SCHEMA,
  convertExternalPayload,
  importExternalFile,
} from '../plugins/travel-passport/scripts/import-external.mjs';
import {
  MCP_APP_MIME,
  WORKBENCH_URI,
  handleRpcRequest,
} from '../plugins/travel-passport/mcp-app-server.mjs';

test('Flighty CSV importer generates unverified flight and airport candidates with provenance', () => {
  const csv = [
    'Date,Airline,Flight,From,To,Canceled',
    '2026-04-18,NH,852,TSA,HND,false',
    '2026-04-23,NH,853,HND,TSA,false',
  ].join('\n');

  const bundle = convertExternalPayload({
    format: 'flighty-csv',
    content: csv,
    sourceLabel: 'flighty-2026.csv',
  });
  assert.equal(bundle.schema_version, CANDIDATE_SCHEMA);
  assert.equal(bundle.requires_human_verification, true);
  assert.equal(bundle.counts.flights, 2);
  assert.equal(bundle.counts.region_places, 2);
  assert.equal(bundle.candidates.flights[0].flight_code, 'NH852');
  assert.equal(bundle.candidates.flights[0].verification_status, '待复核');
  assert.match(bundle.candidates.flights[0].evidence_ref, /^external:flighty-csv:flighty-2026\.csv#L2$/);
});

test('Apple Photos GPS cluster and CN rail/air JSON importers preserve strict candidate status', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'journey-modern-v030-'));
  try {
    const photosPath = join(dir, 'photos-clusters.json');
    await writeFile(photosPath, JSON.stringify([
      { date: '2026-10-02', city: 'Kyoto', country: 'Japan', country_code: 'JP', latitude: 35.0116, longitude: 135.7681, photo_count: 14 },
      { date: '2026-10-03', city: 'Osaka', country: 'Japan', country_code: 'JP', latitude: 34.6937, longitude: 135.5023, photo_count: 9 },
    ]));
    const photoBundle = await importExternalFile({ format: 'apple-photos-json', inputPath: photosPath });
    assert.equal(photoBundle.counts.region_places, 2);
    assert.equal(photoBundle.counts.visits, 2);
    assert.ok(photoBundle.candidates.regionPlaces.every(p => p.核定结论 === '待复核'));

    const railBundle = convertExternalPayload({
      format: 'cn-rail-air-json',
      content: JSON.stringify([
        { mode: 'rail', code: 'G2', date: '2026-06-15', from: '上海虹桥', to: '北京南', duration_minutes: 270 },
        { mode: 'air', code: 'MU5101', date: '2026-06-18', from: '北京首都', to: '上海虹桥' },
      ]),
    });
    assert.equal(railBundle.counts.ground, 1);
    assert.equal(railBundle.counts.flights, 1);
    assert.equal(railBundle.candidates.ground[0].交通方式, '铁路');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('MCP Apps server exposes text/html;profile=mcp-app workbench and preview tool', async () => {
  const readRes = await handleRpcRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'resources/read',
    params: { uri: WORKBENCH_URI },
  });
  assert.equal(readRes.result.contents[0].mimeType, MCP_APP_MIME);
  assert.match(readRes.result.contents[0].text, /data-opl-family="opl-apps"/);

  const previewRes = await handleRpcRequest({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'journey_atlas_preview_external_import',
      arguments: {
        format: 'flighty-csv',
        inline_content: 'Date,Airline,Flight,From,To\n2026-09-01,BR,198,TPE,NRT\n',
      },
    },
  });
  assert.equal(previewRes.result.isError, false);
  assert.equal(previewRes.result.structuredContent.counts.flights, 1);
});
