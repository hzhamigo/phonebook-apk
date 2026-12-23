#!/usr/bin/env node
/*
 * 掌上号簿 · 局域网共享服务（零依赖，仅需 Node.js 18+）
 *
 * 用法：
 *   node server.js            # 默认端口 8080
 *   PORT=9000 node server.js  # 指定端口
 *
 * 功能：
 *   1. 托管本目录下的静态文件（PWA 应用）
 *   2. 提供 /api/db 读写接口，数据保存到 ./data/db.json
 *      同一局域网内的手机访问 http://电脑IP:8080 即可共用一份名册
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 8 * 1024 * 1024; // 8MB

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

/* 不允许通过静态服务访问的路径前缀（数据、服务脚本、打包工程等） */
const BLOCKED = ['/data', '/android', '/server.js', '/.github', '/.git'];

/* ---------- 数据层 ---------- */
let state = { rev: 0, updatedAt: 0, data: null };
let writeChain = Promise.resolve();

function loadState() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const j = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (j && typeof j.rev === 'number') {
        state = { rev: j.rev, updatedAt: j.updatedAt || 0, data: j.data || null };
        return;
      }
    }
  } catch (e) {
    console.error('[warn] 读取 data/db.json 失败，将以空数据启动：', e.message);
  }
}

function saveState() {
  const snapshot = JSON.stringify(state);
  writeChain = writeChain.then(() => new Promise((resolve, reject) => {
    fs.mkdir(DATA_DIR, { recursive: true }, (err) => {
      if (err) return reject(err);
      const tmp = DB_FILE + '.tmp';
      fs.writeFile(tmp, snapshot, 'utf8', (err2) => {
        if (err2) return reject(err2);
        fs.rename(tmp, DB_FILE, (err3) => (err3 ? reject(err3) : resolve()));
      });
    });
  })).catch((e) => { console.error('[error] 写入 data/db.json 失败：', e.message); });
  return writeChain;
}

/* ---------- 工具 ---------- */
function sendJSON(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isValidDB(d) {
  return !!(d && typeof d === 'object' && Array.isArray(d.departments) && Array.isArray(d.entries));
}

/* ---------- API ---------- */
async function handleApi(req, res, pathname) {
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJSON(res, 200, { ok: true, app: 'phonebook', rev: state.rev, hasData: !!state.data, updatedAt: state.updatedAt });
  }
  if (pathname === '/api/db' && req.method === 'GET') {
    return sendJSON(res, 200, { rev: state.rev, updatedAt: state.updatedAt, data: state.data });
  }
  if (pathname === '/api/db' && req.method === 'PUT') {
    let body;
    try { body = await readBody(req); }
    catch (e) { return sendJSON(res, 413, { error: 'payload_too_large' }); }
    let j;
    try { j = JSON.parse(body || '{}'); }
    catch (e) { return sendJSON(res, 400, { error: 'invalid_json' }); }
    if (!j || !isValidDB(j.data)) return sendJSON(res, 400, { error: 'invalid_data', message: 'data 需包含 departments 与 entries 数组' });
    state = { rev: state.rev + 1, updatedAt: Date.now(), data: j.data };
    await saveState();
    console.log(`[${new Date().toLocaleTimeString('zh-CN', { hour12: false })}] 保存名册 rev=${state.rev} · ${state.data.departments.length} 个部门 / ${state.data.entries.length} 条号码`);
    return sendJSON(res, 200, { rev: state.rev, updatedAt: state.updatedAt });
  }
  if (pathname === '/api/db' && req.method === 'OPTIONS') {
    res.writeHead(204, { Allow: 'GET, PUT, OPTIONS' });
    return res.end();
  }
  return sendJSON(res, 404, { error: 'not_found' });
}

/* ---------- 静态文件 ---------- */
function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end('Method Not Allowed');
  }
  let rel;
  try { rel = decodeURIComponent(pathname); }
  catch (e) { res.writeHead(400); return res.end('Bad Request'); }
  if (rel === '/' || rel === '') rel = '/index.html';

  if (BLOCKED.some((p) => rel === p || rel.startsWith(p + '/'))) { res.writeHead(403); return res.end('Forbidden'); }
  if (rel.includes('\0') || rel.includes('\\')) { res.writeHead(400); return res.end('Bad Request'); }

  const filePath = path.normalize(path.join(ROOT, rel));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  if (path.basename(filePath).startsWith('.')) { res.writeHead(403); return res.end('Forbidden'); }

  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404 Not Found'); }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': type,
      'Content-Length': st.size,
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600'
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

/* ---------- 启动 ---------- */
const server = http.createServer((req, res) => {
  let pathname = '/';
  try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (e) { pathname = '/'; }
  if (pathname.startsWith('/api/')) {
    handleApi(req, res, pathname).catch((e) => {
      console.error('[error]', e);
      if (!res.headersSent) sendJSON(res, 500, { error: 'server_error' });
    });
    return;
  }
  serveStatic(req, res, pathname);
});

loadState();
server.listen(PORT, HOST, () => {
  const nets = os.networkInterfaces();
  const addrs = [];
  Object.keys(nets).forEach((name) => {
    (nets[name] || []).forEach((ni) => {
      if (ni.family === 'IPv4' && !ni.internal) addrs.push(ni.address);
    });
  });
  console.log('');
  console.log('  掌上号簿 · 局域网共享服务已启动');
  console.log('  ' + '-'.repeat(46));
  console.log('  本机访问：   http://localhost:' + PORT);
  addrs.forEach((a) => console.log('  手机访问：   http://' + a + ':' + PORT + '   （需在同一局域网 / Wi-Fi）'));
  console.log('  数据文件：   ' + DB_FILE);
  console.log('  当前数据：   ' + (state.data ? (state.data.departments.length + ' 个部门 / ' + state.data.entries.length + ' 条号码，rev=' + state.rev) : '空（等待手机首次连接时自动上传本机名册）'));
  console.log('  停止服务：   按 Ctrl + C');
  console.log('');
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error('端口 ' + PORT + ' 已被占用，请换一个端口，例如：PORT=9000 node server.js');
    process.exit(1);
  }
  throw e;
});
