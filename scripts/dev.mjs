import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createConnection } from 'node:net';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const route = process.argv[2];
const remotePort = Number(process.argv[3]);
const localUi = process.argv.includes('--ui-local');
const noOpen = process.argv.includes('--no-open');
if (!route || !Number.isInteger(remotePort) || remotePort < 1 || remotePort > 65535) {
  console.error('用法：node scripts/dev.mjs <路由> <remote port> [--ui-local]');
  process.exit(1);
}

const reloadPort = 4390;
const appRoot = process.cwd();
const shellRoot = join(appRoot, '..', 'noah-shell');
const url = `http://localhost:4200/${route}`;
const children = new Set();
let stopping = false;

function portOpen(port) {
  const probe = (host) => new Promise((resolve, reject) => {
    const socket = createConnection({ port, host });
    const finish = (open) => {
      socket.removeAllListeners();
      socket.destroy();
      if (open) resolve();
      else reject();
    };
    socket.setTimeout(400);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
  return Promise.any([probe('127.0.0.1'), probe('::1')]).then(() => true, () => false);
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGINT');
  setTimeout(() => process.exit(code), 200);
}

function launch(command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    env: localUi ? { ...process.env, NOAH_UI_LOCAL: '1' } : process.env,
    stdio: 'inherit',
  });
  children.add(child);
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!stopping && !signal && code) stop(code);
  });
  return child;
}

function listenForShellReload() {
  const clients = new Set();
  const latestEvents = new Map();
  const server = createServer((request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }
    if (request.url === '/health') {
      response.writeHead(200, { 'Content-Type': 'text/plain' });
      response.end('ok');
      return;
    }
    if (request.url === '/events') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      response.write(':\n\n');
      for (const event of latestEvents.values()) response.write(event);
      clients.add(response);
      response.on('close', () => clients.delete(response));
      return;
    }
    if (request.method === 'POST' && request.url?.startsWith('/reload?')) {
      const app = new URLSearchParams(request.url.slice('/reload?'.length)).get('app');
      if (!app || !/^[a-z][a-z0-9-]*$/.test(app)) {
        response.writeHead(400);
        response.end();
        return;
      }
      tellClients(app);
      response.writeHead(204);
      response.end();
      return;
    }
    response.writeHead(404);
    response.end();
  });

  function tellClients(app) {
    const event = `event: reload\ndata: ${JSON.stringify({ app, rebuiltAt: Date.now() })}\n\n`;
    latestEvents.set(app, event);
    for (const client of clients) client.write(event);
  }

  return new Promise((resolve) => {
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') resolve(postShellReload);
      else throw error;
    });
    server.listen(reloadPort, '127.0.0.1', () => resolve(() => tellClients(route)));
  });
}

function postShellReload() {
  fetch(`http://127.0.0.1:${reloadPort}/reload?app=${encodeURIComponent(route)}`, { method: 'POST' }).catch(() => {});
}

function watchRebuild(reload) {
  let text = '';
  let waiting = false;
  let federation = false;
  let built = false;
  const federationDone = 'Done!';
  const completedMarkers = [
    federationDone,
    'Application bundle generation complete.',
    'Browser application bundle generation complete.',
    'Compiled successfully.',
  ];
  const failedMarkers = [
    'Application bundle generation failed.',
    'Browser application bundle generation failed.',
    'Failed to compile.',
  ];
  return (chunk) => {
    text += chunk.toString();
    federation ||= text.includes('Building federation artefacts');
    if (text.length > 8000) text = text.slice(-8000);
    const failed = failedMarkers
      .map((marker) => ({ marker, index: text.indexOf(marker) }))
      .filter(({ index }) => index >= 0)
      .sort((left, right) => left.index - right.index)[0];
    const completed = completedMarkers
      .map((marker) => ({ marker, index: text.indexOf(marker) }))
      .filter(({ index }) => index >= 0)
      .sort((left, right) => left.index - right.index)[0];
    if (failed && (!completed || failed.index < completed.index)) {
      text = text.slice(failed.index + failed.marker.length);
    }
    // Angular reports completion before Native Federation publishes the rebuilt routes.
    const markers = federation && built ? [federationDone] : completedMarkers;
    const nextCompleted = markers
      .map((marker) => ({ marker, index: text.indexOf(marker) }))
      .filter(({ index }) => index >= 0)
      .sort((left, right) => left.index - right.index)[0];
    if (!nextCompleted) return;
    text = text.slice(nextCompleted.index + nextCompleted.marker.length);
    if (!built) {
      built = true;
      return;
    }
    if (waiting) return;
    waiting = true;
    setTimeout(() => {
      waiting = false;
      console.log('這個 app 編完了，請 Shell 重新整理。');
      reload();
    }, 200);
  };
}

function launchApp(reload) {
  const args = ['ng', 'serve'];
  if (localUi) args.push('--configuration', 'ui-local');
  const child = spawn('npx', args, {
    cwd: appRoot,
    env: localUi ? { ...process.env, NOAH_UI_LOCAL: '1' } : process.env,
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  children.add(child);
  const watch = watchRebuild(reload);
  const forward = (stream, chunk) => {
    stream.write(chunk);
    watch(chunk);
  };
  child.stdout.on('data', (chunk) => forward(process.stdout, chunk));
  child.stderr.on('data', (chunk) => forward(process.stderr, chunk));
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!stopping && !signal && code) stop(code);
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

const shellAlreadyUp = await portOpen(4200);
const reloadShell = await listenForShellReload();
console.log(`這個 app 從 ${url} 進去。`);
if (!existsSync(join(shellRoot, 'package.json'))) {
  console.error('找不到旁邊的 noah-shell。');
  process.exit(1);
}
if (shellAlreadyUp) {
  console.log(localUi
    ? 'Shell 已在 4200，沿用現有服務；要讓 Shell 也載入本機 UI，請先用 npm run start:ui-local 啟動 Shell。'
    : 'Shell 已在 4200，沿用。');
} else {
  console.log('Shell 還沒開，一起啟動。');
}

let remoteReady = false;
launchApp(() => {
  if (remoteReady) reloadShell();
});

async function waitUntilReady(probe) {
  const deadline = Date.now() + 180000;
  while (!stopping && Date.now() < deadline) {
    if (await probe()) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

function remoteEntryReady() {
  return fetch(`http://localhost:${remotePort}/remoteEntry.json`, {
    signal: AbortSignal.timeout(1000),
  }).then(async (response) => response.ok && (await response.json()).exposes?.length > 0)
    .catch(() => false);
}

if (await waitUntilReady(remoteEntryReady)) {
  remoteReady = true;
  if (await portOpen(4200)) {
    reloadShell();
  } else {
    launch('npm', localUi ? ['run', 'start:ui-local'] : ['start'], shellRoot);
  }
}

if (remoteReady && await waitUntilReady(() => portOpen(4200))) {
  console.log(`開 ${url}`);
  if (process.platform === 'darwin' && !noOpen) spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
} else if (!stopping) {
  console.log(`還在編譯。好了之後開 ${url}`);
}
