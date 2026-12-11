#!/usr/bin/env node
/**
 * Standard MCP Apps (`text/html;profile=mcp-app`) server for Journey Atlas.
 * Serves the interactive travel passport & candidate-import workbench while
 * preserving strict read-only workspace separation.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildAnnual, buildOverview, buildRegions, runStatus } from './app-contribution.mjs';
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
  <title>OPL / Journey Atlas Workbench</title>
  <style>
    :root {
      color-scheme: light dark;
      --opl-bg-app: #fafafa; --opl-bg-surface: #ffffff; --opl-bg-subtle: #f5f5f7; --opl-bg-inset: #f1f2f5;
      --opl-bg-topbar: rgba(255,255,255,0.88);
      --opl-ink-primary: #171717; --opl-ink-secondary: #404040; --opl-ink-muted: #6b7280;
      --opl-border: #e5e5e5; --opl-border-strong: #d1d5db;
      --opl-accent: #0369a1; --opl-accent-soft: #f0f9ff; --opl-accent-border: #bae6fd;
      --opl-ok: #15803d; --opl-ok-soft: #f0fdf4;
      --opl-font-sans: -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", sans-serif;
    }
    html[data-theme="dark"] {
      color-scheme: dark;
      --opl-bg-app: #0c0d10; --opl-bg-surface: #161921; --opl-bg-subtle: #13151b; --opl-bg-inset: #1e222d;
      --opl-bg-topbar: rgba(12,13,16,0.86);
      --opl-ink-primary: #f3f4f6; --opl-ink-secondary: #b4bac8; --opl-ink-muted: #8b93a6;
      --opl-border: rgba(255,255,255,0.11); --opl-border-strong: rgba(255,255,255,0.18);
      --opl-accent: #38bdf8; --opl-accent-soft: rgba(56,189,248,0.13); --opl-accent-border: rgba(56,189,248,0.34);
      --opl-ok: #22c55e; --opl-ok-soft: rgba(34,197,94,0.14);
    }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --opl-bg-app: #0c0d10; --opl-bg-surface: #161921; --opl-bg-subtle: #13151b; --opl-bg-inset: #1e222d;
        --opl-bg-topbar: rgba(12,13,16,0.86);
        --opl-ink-primary: #f3f4f6; --opl-ink-secondary: #b4bac8; --opl-ink-muted: #8b93a6;
        --opl-border: rgba(255,255,255,0.11); --opl-border-strong: rgba(255,255,255,0.18);
        --opl-accent: #38bdf8; --opl-accent-soft: rgba(56,189,248,0.13); --opl-accent-border: rgba(56,189,248,0.34);
        --opl-ok: #22c55e; --opl-ok-soft: rgba(34,197,94,0.14);
      }
    }
    * { box-sizing: border-box; }
    body { margin: 0; font: 13.5px/1.5 var(--opl-font-sans); background: var(--opl-bg-app); color: var(--opl-ink-primary); }
    .opl-wb-topbar { height: 48px; padding: 0 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--opl-bg-topbar); backdrop-filter: blur(16px); border-bottom: 1px solid var(--opl-border); position: sticky; top: 0; z-index: 10; }
    .opl-wb-brand { display: inline-flex; align-items: center; gap: 8px; }
    .opl-wb-mark { width: 22px; height: 22px; }
    .opl-wb-parent { font-weight: 700; font-size: 13px; }
    .opl-wb-sep { color: var(--opl-ink-muted); }
    .opl-wb-product { font-weight: 580; font-size: 13px; color: var(--opl-ink-secondary); }
    .badge { font-size: 11.5px; padding: 2px 9px; border-radius: 999px; border: 1px solid var(--opl-accent-border); background: var(--opl-accent-soft); color: var(--opl-accent); font-weight: 600; }
    .container { padding: 16px; display: grid; gap: 14px; max-width: 960px; margin: 0 auto; }
    .card { background: var(--opl-bg-surface); border: 1px solid var(--opl-border); border-radius: 12px; padding: 14px 16px; }
    .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 10px; margin-top: 12px; }
    .metric { background: var(--opl-bg-subtle); border: 1px solid var(--opl-border); border-radius: 10px; padding: 10px 12px; }
    .metric .lbl { font-size: 11.5px; color: var(--opl-ink-muted); }
    .metric .val { font-size: 19px; font-weight: 680; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .btn { appearance: none; height: 30px; padding: 0 11px; border-radius: 8px; border: 1px solid var(--opl-border); background: var(--opl-bg-surface); color: var(--opl-ink-primary); font: 580 12px var(--opl-font-sans); cursor: pointer; }
    .btn:hover { background: var(--opl-bg-subtle); border-color: var(--opl-border-strong); }
    .btn-accent { background: var(--opl-accent); color: #fff; border-color: transparent; }
    .regions { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; margin-top: 10px; }
    .region-item { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--opl-border); background: var(--opl-bg-subtle); font-size: 12px; display: flex; justify-content: space-between; gap: 8px; }
    textarea, select { width: 100%; border: 1px solid var(--opl-border); border-radius: 8px; background: var(--opl-bg-subtle); color: var(--opl-ink-primary); padding: 8px 10px; font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
    .candidates { margin-top: 10px; font-size: 12px; color: var(--opl-ink-secondary); white-space: pre-wrap; max-height: 180px; overflow: auto; }
  </style>
</head>
<body data-opl-family="opl-apps">
  <header class="opl-wb-topbar">
    <div class="opl-wb-brand">
      <svg class="opl-wb-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="var(--opl-bg-surface)" stroke="var(--opl-border)"/><path d="M5.4 11.4A6.8 6.8 0 0 1 11.2 5.3" stroke="#3b5998" stroke-width="2.1" stroke-linecap="round"/><path d="M13.6 5.4A6.8 6.8 0 0 1 18.5 10.1" stroke="#10b981" stroke-width="2.1" stroke-linecap="round"/><path d="M18.3 14.3A6.8 6.8 0 0 1 5.7 14.2" stroke="var(--opl-accent)" stroke-width="2.1" stroke-linecap="round"/><circle cx="18.7" cy="12.1" r="1.7" fill="#f59e0b"/><rect x="8.3" y="7.8" width="7.4" height="8.6" rx="1.7" fill="var(--opl-bg-subtle)" stroke="var(--opl-border-strong)" stroke-width="0.9"/><rect x="9.6" y="9.3" width="2.6" height="1.8" rx="0.5" fill="var(--opl-accent)"/><path d="M9.6 12.6h4.6M9.6 14.3h3.4" stroke="#10b981" stroke-width="1.1" stroke-linecap="round"/></svg>
      <span class="opl-wb-parent">OPL</span><span class="opl-wb-sep">/</span><span class="opl-wb-product">Journey Atlas</span>
      <span class="badge" id="host-badge">MCP Apps · 只读数据隔离</span>
    </div>
    <div style="display:flex;gap:8px;align-items:center">
      <button type="button" class="btn" id="refresh-btn">刷新快照</button>
      <button type="button" class="btn" id="theme-btn" aria-label="切换主题">深浅色</button>
    </div>
  </header>
  <div class="container">
    <section class="card">
      <div class="toolbar">
        <strong>旅行护照与多源轨迹审阅台</strong>
        <span id="workspace-state" style="font-size:12px;color:var(--opl-ink-muted)">等待宿主结果或点击刷新快照</span>
      </div>
      <div class="metrics">
        <div class="metric"><div class="lbl">累计里程</div><div class="val" id="m-km">-- km</div></div>
        <div class="metric"><div class="lbl">到访国家/地区</div><div class="val" id="m-countries">--</div></div>
        <div class="metric"><div class="lbl">飞行时长</div><div class="val" id="m-hours">-- h</div></div>
        <div class="metric"><div class="lbl">覆盖分区</div><div class="val" id="m-regions">--</div></div>
      </div>
      <div class="regions" id="region-list"></div>
    </section>
    <section class="card">
      <div class="toolbar" style="margin-bottom:8px">
        <strong>外部航旅候选轨迹只读预审（Flighty / 相册 GPS / 12306）</strong>
        <div style="display:flex;gap:6px;align-items:center">
          <select id="import-format" style="width:auto;height:30px;padding:0 8px">
            <option value="flighty-csv">Flighty CSV</option>
            <option value="apple-photos-json">Apple Photos JSON</option>
            <option value="rail-flight-json">12306 / 航旅纵横 JSON</option>
          </select>
          <button type="button" class="btn btn-accent" id="preview-import-btn">解析候选记录</button>
        </div>
      </div>
      <textarea id="import-inline" rows="3" placeholder="粘贴导出片段进行只读候选解析（不会改写正式旅行 CSV 账本）…"></textarea>
      <div class="candidates" id="import-output"></div>
    </section>
  </div>
  <script>
    (function() {
      const $ = (id) => document.getElementById(id);
      const pending = new Map();
      let nextId = 1;
      function rpc(method, params) {
        return new Promise((resolve, reject) => {
          if (!window.parent || window.parent === window) return reject(new Error("当前为独立浏览器预览模式"));
          const id = nextId++;
          const t = setTimeout(() => { pending.delete(id); reject(new Error("宿主响应超时")); }, 15000);
          pending.set(id, { resolve, reject, t });
          window.parent.postMessage({ jsonrpc: "2.0", id, method, params }, "*");
        });
      }
      function renderPayload(data) {
        if (!data || typeof data !== "object") return;
        if (Array.isArray(data.candidates)) {
          $("import-output").textContent = "解析成功：" + data.candidates.length + " 条候选记录\n" + JSON.stringify(data.candidates.slice(0, 5), null, 2);
          return;
        }
        $("workspace-state").textContent = data.state === "ready" ? "工作区已就绪（只读隔离）" : ("状态：" + (data.state || "未知"));
        const item = data.overview && data.overview.items && data.overview.items[0];
        if (item) {
          $("m-km").textContent = Number(item.km || 0).toLocaleString("en-US") + " km";
          $("m-countries").textContent = String(item.countries ?? "--");
          $("m-hours").textContent = String(item.flight_hours ?? "--") + " h";
        }
        const regs = (data.regions && data.regions.items) || [];
        $("m-regions").textContent = regs.length ? (regs.length + " 个分区") : "--";
        $("region-list").replaceChildren(...regs.slice(0, 8).map((r) => {
          const d = document.createElement("div");
          d.className = "region-item";
          const left = document.createElement("span");
          left.textContent = r.title || r.region_id;
          const right = document.createElement("strong");
          right.textContent = (r.visited != null && r.denominator ? (r.visited + "/" + r.denominator) : (Math.round(r.km || 0) + " km"));
          d.append(left, right);
          return d;
        }));
      }
      function extractPayload(res) {
        if (!res) return null;
        if (res.structuredContent) return res.structuredContent;
        const txt = res.content && res.content[0] && res.content[0].text;
        if (txt) { try { return JSON.parse(txt); } catch (_) {} }
        return res;
      }
      window.addEventListener("message", (ev) => {
        const msg = ev.data;
        if (!msg || msg.jsonrpc !== "2.0") return;
        if (msg.id !== undefined && pending.has(msg.id)) {
          const p = pending.get(msg.id); clearTimeout(p.t); pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message || "RPC Error"));
          else p.resolve(msg.result);
          return;
        }
        if (msg.method === "ui/notifications/host-context-changed" && msg.params && msg.params.theme) {
          document.documentElement.dataset.theme = msg.params.theme;
        } else if (msg.method === "ui/notifications/tool-result") {
          renderPayload(extractPayload(msg.params));
        }
      });
      $("theme-btn").onclick = () => {
        const cur = document.documentElement.dataset.theme;
        document.documentElement.dataset.theme = cur === "dark" ? "light" : "dark";
      };
      $("refresh-btn").onclick = async () => {
        try {
          const res = await rpc("tools/call", { name: "open_journey_atlas_workbench", arguments: {} });
          renderPayload(extractPayload(res));
        } catch (err) { $("workspace-state").textContent = err.message; }
      };
      $("preview-import-btn").onclick = async () => {
        const inline = $("import-inline").value.trim();
        if (!inline) { $("import-output").textContent = "请先粘贴待预审文本内容"; return; }
        try {
          const res = await rpc("tools/call", {
            name: "journey_atlas_preview_external_import",
            arguments: { format: $("import-format").value, inline_content: inline },
          });
          renderPayload(extractPayload(res));
        } catch (err) { $("import-output").textContent = "解析失败：" + err.message; }
      };
      if (window.parent && window.parent !== window) {
        rpc("ui/initialize", {
          protocolVersion: "2026-01-26",
          appInfo: { name: "journey-atlas", version: "0.3.0" },
          appCapabilities: { availableDisplayModes: ["inline", "fullscreen"] },
        }).then((initRes) => {
          if (initRes && initRes.hostContext && initRes.hostContext.theme) {
            document.documentElement.dataset.theme = initRes.hostContext.theme;
          }
          $("host-badge").textContent = "MCP Host 已连接 · 只读隔离";
          window.parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/initialized", params: {} }, "*");
          return rpc("tools/call", { name: "open_journey_atlas_workbench", arguments: {} });
        }).then((snap) => renderPayload(extractPayload(snap))).catch(() => {});
      }
    })();
  </script>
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

async function readWorkspaceSnapshot(workspaceDir, year) {
  const target = workspaceDir || process.env.JOURNEY_ATLAS_WORKSPACE || process.env.OPL_PROFILE_WORKSPACE;
  if (!target) {
    return { state: 'workspace_unbound', supported_import_formats: SUPPORTED_FORMATS };
  }
  const root = resolve(target);
  if (!existsSync(join(root, 'data/atlas-config.json'))) {
    return { state: 'workspace_unconfigured', workspace: root, supported_import_formats: SUPPORTED_FORMATS };
  }
  let status = { sharing: {}, regions: {} };
  let statusWarning = null;
  try {
    status = await runStatus(root);
  } catch (err) {
    statusWarning = String(err?.message || err);
  }
  return {
    state: 'ready',
    workspace: root,
    overview: buildOverview(root, status).data,
    regions: buildRegions(root, status).data,
    annual: year ? buildAnnual(root, status, year).data : null,
    ...(statusWarning ? { status_degraded: true, status_warning: statusWarning } : {}),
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
        payload = await readWorkspaceSnapshot(args.workspace, args.year);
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
  const frameQueue = [];
  let draining = false;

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

  const drainQueue = async () => {
    if (draining) return;
    draining = true;
    try {
      while (frameQueue.length > 0) {
        const { raw, framed } = frameQueue.shift();
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, framed);
          continue;
        }
        try {
          const resp = await handleRpcRequest(parsed);
          send(resp, framed);
        } catch (err) {
          const reqId = parsed && typeof parsed === 'object' && 'id' in parsed ? parsed.id : null;
          if (reqId !== null && reqId !== undefined) {
            send({ jsonrpc: '2.0', id: reqId, error: { code: -32603, message: String(err?.message || err) } }, framed);
          }
        }
      }
    } finally {
      draining = false;
    }
  };

  process.stdin.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const headerMatch = buffer.toString('utf8', 0, Math.min(buffer.length, 128)).match(/^Content-Length:\s*(\d+)\r?\n\r?\n/i);
      if (headerMatch) {
        const headerLen = Buffer.byteLength(headerMatch[0], 'utf8');
        const bodyLen = Number(headerMatch[1]);
        if (buffer.length < headerLen + bodyLen) break;
        const raw = buffer.subarray(headerLen, headerLen + bodyLen).toString('utf8');
        buffer = buffer.subarray(headerLen + bodyLen);
        frameQueue.push({ raw, framed: true });
      } else {
        const nl = buffer.indexOf(0x0a);
        if (nl < 0) break;
        const line = buffer.subarray(0, nl).toString('utf8').trim();
        buffer = buffer.subarray(nl + 1);
        if (!line) continue;
        frameQueue.push({ raw: line, framed: false });
      }
    }
    void drainQueue();
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  serveStdio();
}
