#!/usr/bin/env node
/**
 * Standard MCP Apps (`text/html;profile=mcp-app`) server for Journey Atlas.
 * Serves the interactive travel passport & candidate-import workbench while
 * preserving strict read-only workspace separation.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildAnnual, buildOverview, buildRegions } from './app-contribution.mjs';
import { convertExternalPayload, importExternalFile, SUPPORTED_FORMATS } from './scripts/import-external.mjs';

const CARRIER_ROOT = dirname(fileURLToPath(import.meta.url));
export const SERVER_NAME = 'journey-atlas';
export const WORKBENCH_URI = 'ui://journey-atlas/workbench.html';
export const MCP_APP_MIME = 'text/html;profile=mcp-app';

function readPackageVersion() {
  try {
    const pkg = JSON.parse(readFileSync(join(CARRIER_ROOT, 'opl-package.json'), 'utf8'));
    return String(pkg.identity?.version || '0.3.0');
  } catch {
    return '0.3.0';
  }
}

const WORKBENCH_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Journey Atlas Workbench</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 16px; background: Canvas; color: CanvasText; }
    .panel { border: 1px solid rgba(128,128,128,0.28); border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; }
    .header { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .badge { font-size: 12px; padding: 3px 10px; border-radius: 999px; border: 1px solid rgba(128,128,128,0.35); }
    .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-top: 12px; }
    .metric { border: 1px solid rgba(128,128,128,0.22); border-radius: 10px; padding: 10px; }
    .metric .val { font-size: 20px; font-weight: 600; margin-top: 4px; }
    .metric .lbl { font-size: 12px; opacity: 0.75; }
  </style>
</head>
<body data-opl-family="opl-apps">
  <div class="panel">
    <div class="header">
      <strong>Journey Atlas · 旅行护照与多源轨迹审阅台</strong>
      <span class="badge">MCP Apps · 只读数据隔离</span>
    </div>
    <p style="font-size:13px;opacity:0.8;margin:8px 0 0;">
      统一审阅全球旅行护照、分区覆盖率、年度回顾及 Flighty / Apple Photos / 12306 航旅候选导入清单。
    </p>
    <div class="metrics">
      <div class="metric"><div class="lbl">全球护照</div><div class="val" id="m-km">-- km</div></div>
      <div class="metric"><div class="lbl">到访国家/地区</div><div class="val" id="m-countries">--</div></div>
      <div class="metric"><div class="lbl">候选轨迹导入器</div><div class="val">Flighty · 相册 · 铁航</div></div>
    </div>
  </div>
</body>
</html>
`;

export const TOOLS = [
  {
    name: 'open_journey_atlas_workbench',
    title: 'Journey Atlas · 旅行护照工作台',
    description: 'Open the Journey Atlas interactive travel passport, regional coverage, and annual review MCP App.',
    inputSchema: {
      type: 'object',
      properties: {
        workspace: { type: 'string', description: 'Optional Journey Atlas workspace directory override' },
        year: { type: 'integer', description: 'Optional annual review year' },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    _meta: { ui: { resourceUri: WORKBENCH_URI } },
  },
  {
    name: 'journey_atlas_preview_external_import',
    title: 'Preview External Travel Trajectory Candidates',
    description: 'Parse Flighty CSV, Apple Photos GPS clusters JSON, or 12306/Umetrip itinerary JSON into unverified Journey Atlas candidate records without mutating workspace CSVs.',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: SUPPORTED_FORMATS },
        input_path: { type: 'string', description: 'Path to local export file' },
        inline_content: { type: 'string', description: 'Inline file content when previewing directly' },
      },
      required: ['format'],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    _meta: { ui: { resourceUri: WORKBENCH_URI } },
  },
];

function readWorkspaceSnapshot(workspaceDir, year) {
  const target = workspaceDir || process.env.JOURNEY_ATLAS_WORKSPACE || process.env.OPL_PROFILE_WORKSPACE;
  if (!target) {
    return { state: 'workspace_unbound', supported_import_formats: SUPPORTED_FORMATS };
  }
  const root = resolve(target);
  if (!existsSync(join(root, 'data/atlas-config.json'))) {
    return { state: 'workspace_unconfigured', workspace: root, supported_import_formats: SUPPORTED_FORMATS };
  }
  const emptyStatus = { sharing: {}, regions: {} };
  return {
    state: 'ready',
    workspace: root,
    overview: buildOverview(root, emptyStatus).data,
    regions: buildRegions(root, emptyStatus).data,
    annual: year ? buildAnnual(root, emptyStatus, year).data : null,
    supported_import_formats: SUPPORTED_FORMATS,
  };
}

export async function handleRpcRequest(msg) {
  const method = msg?.method;
  const reqId = msg?.id;
  const params = msg?.params && typeof msg.params === 'object' ? msg.params : {};
  if (reqId === undefined || reqId === null) return null;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: reqId,
      result: {
        protocolVersion: String(params.protocolVersion || '2024-11-05'),
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: SERVER_NAME, version: readPackageVersion() },
      },
    };
  }
  if (method === 'ping') {
    return { jsonrpc: '2.0', id: reqId, result: {} };
  }
  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id: reqId, result: { tools: TOOLS } };
  }
  if (method === 'resources/list') {
    return {
      jsonrpc: '2.0',
      id: reqId,
      result: {
        resources: [
          {
            uri: WORKBENCH_URI,
            name: 'journey-atlas-workbench',
            title: 'Journey Atlas Workbench',
            mimeType: MCP_APP_MIME,
          },
        ],
      },
    };
  }
  if (method === 'resources/read') {
    if (params.uri !== WORKBENCH_URI) {
      return { jsonrpc: '2.0', id: reqId, error: { code: -32602, message: `Unknown resource URI: ${params.uri}` } };
    }
    return {
      jsonrpc: '2.0',
      id: reqId,
      result: {
        contents: [{ uri: WORKBENCH_URI, mimeType: MCP_APP_MIME, text: WORKBENCH_HTML }],
      },
    };
  }
  if (method === 'tools/call') {
    const name = params.name;
    const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
    try {
      let payload;
      if (name === 'open_journey_atlas_workbench') {
        payload = readWorkspaceSnapshot(args.workspace, args.year);
      } else if (name === 'journey_atlas_preview_external_import') {
        if (args.input_path) {
          payload = await importExternalFile({ format: args.format, inputPath: args.input_path });
        } else if (typeof args.inline_content === 'string') {
          payload = convertExternalPayload({ format: args.format, content: args.inline_content, sourceLabel: 'inline' });
        } else {
          throw new Error('Provide either input_path or inline_content.');
        }
      } else {
        throw new Error(`Unknown tool: ${name}`);
      }
      return {
        jsonrpc: '2.0',
        id: reqId,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload) }],
          structuredContent: payload,
          isError: false,
        },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id: reqId,
        result: {
          content: [{ type: 'text', text: String(err.message || err) }],
          structuredContent: { error: String(err.message || err) },
          isError: true,
        },
      };
    }
  }
  return { jsonrpc: '2.0', id: reqId, error: { code: -32601, message: `Method not found: ${method}` } };
}

export function serveStdio() {
  let buffer = Buffer.alloc(0);
  const send = (resp, framed) => {
    if (!resp) return;
    const body = Buffer.from(JSON.stringify(resp), 'utf8');
    if (framed) {
      process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
      process.stdout.write(body);
    } else {
      process.stdout.write(body);
      process.stdout.write('\n');
    }
  };

  process.stdin.on('data', async chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const headerMatch = buffer.toString('utf8', 0, Math.min(buffer.length, 128)).match(/^Content-Length:\s*(\d+)\r?\n\r?\n/i);
      if (headerMatch) {
        const headerLen = Buffer.byteLength(headerMatch[0], 'utf8');
        const bodyLen = Number(headerMatch[1]);
        if (buffer.length < headerLen + bodyLen) break;
        const raw = buffer.subarray(headerLen, headerLen + bodyLen).toString('utf8');
        buffer = buffer.subarray(headerLen + bodyLen);
        const resp = await handleRpcRequest(JSON.parse(raw));
        send(resp, true);
      } else {
        const nl = buffer.indexOf(0x0a);
        if (nl < 0) break;
        const line = buffer.subarray(0, nl).toString('utf8').trim();
        buffer = buffer.subarray(nl + 1);
        if (!line) continue;
        const resp = await handleRpcRequest(JSON.parse(line));
        send(resp, false);
      }
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  serveStdio();
}
