import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND = path.join(ROOT, 'backend');
const FRONTEND = path.join(ROOT, 'frontend');
const BACKEND_PORT = 4000;
const FRONTEND_PORT = 5173;
const API_URL = 'http://localhost:4000';
const FRONTEND_URL = 'http://localhost:5173';
const startedChildren = [];
let shuttingDown = false;

function buildDemoEnvironment(base = process.env) {
  return {
    ...base,
    NODE_ENV: 'development',
    PORT: String(BACKEND_PORT),
    FRONTEND_ORIGIN: FRONTEND_URL,
    ENABLE_SYNTHETIC_TEST_ENDORSEMENTS: 'true',
    VITE_ENABLE_SYNTHETIC_TEST_ENDORSEMENTS: 'true',
    VITE_API_URL: API_URL,
  };
}

function capabilityAgreement({ development, viteFlag, viteServerFlag, backendFlag }) {
  return development === true && viteFlag === 'true' && viteServerFlag === true && backendFlag === true;
}

function isManagedLab5Process(commandLine, service) {
  const normalized = String(commandLine ?? '').replaceAll('\\', '/').toLowerCase();
  const root = ROOT.replaceAll('\\', '/').toLowerCase().replace(/\/$/, '');
  if (!normalized.includes(root)) return false;
  if (service === 'backend') return /(?:src\/server\.ts|dist\/server\.js)/.test(normalized) && /(?:tsx|node|server)/.test(normalized);
  return /vite/.test(normalized) && /(?:--host|--port|preview|vite\.js)/.test(normalized);
}

function parseNetstatPids(output, port) {
  return [...new Set(String(output).split(/\r?\n/).flatMap((line) => {
    const cols = line.trim().split(/\s+/);
    const pid = Number(cols[4]);
    return cols[1]?.endsWith(`:${port}`) && cols[3] === 'LISTENING' && Number.isInteger(pid) && pid > 0 ? [pid] : [];
  }))];
}

function selfTest() {
  const input = { MONGODB_URI: 'mongodb://synthetic-user:synthetic-password@example.invalid/application' };
  const env = buildDemoEnvironment(input);
  assert.equal(env.NODE_ENV, 'development');
  assert.equal(env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS, 'true');
  assert.equal(env.VITE_ENABLE_SYNTHETIC_TEST_ENDORSEMENTS, 'true');
  assert.equal(env.VITE_API_URL, API_URL);
  assert.equal(env.MONGODB_URI, input.MONGODB_URI);
  assert.equal(capabilityAgreement({ development: true, viteFlag: 'true', viteServerFlag: true, backendFlag: true }), true);
  assert.equal(capabilityAgreement({ development: true, viteFlag: 'true', viteServerFlag: false, backendFlag: true }), false);
  assert.equal(capabilityAgreement({ development: false, viteFlag: 'true', viteServerFlag: true, backendFlag: true }), false);
  assert.equal(isManagedLab5Process(`${ROOT}\\node_modules\\tsx\\dist\\cli.mjs watch src/server.ts`, 'backend'), true);
  assert.equal(isManagedLab5Process(`${ROOT}\\node_modules\\vite\\bin\\vite.js --host localhost`, 'frontend'), true);
  assert.equal(isManagedLab5Process('C:\\other-project\\node_modules\\vite\\bin\\vite.js --host localhost', 'frontend'), false);
  assert.deepEqual(parseNetstatPids(' TCP 0.0.0.0:4000 0.0.0.0:0 LISTENING 42\n TCP 127.0.0.1:1 0.0.0.0:0 LISTENING 0', 4000), [42]);
  console.log('SELF-TEST PASS: flag propagation, capability agreement, and conservative process ownership checks.');
}

function say(message) { console.log(`[Homework 1 demo] ${message}`); }

async function fetchJson(url, timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    let body = null;
    try { body = await response.json(); } catch { /* Non-JSON means the service is not this project's endpoint. */ }
    return { response, body };
  } catch (error) {
    const name = error instanceof Error ? error.name : 'UnknownError';
    return { response: null, body: null, errorCategory: name === 'AbortError' ? 'timeout' : 'not-ready' };
  } finally { clearTimeout(timer); }
}

async function portIsFree(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', (error) => resolve(error.code !== 'EADDRINUSE' && error.code !== 'EACCES'));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
}

function listeningPids(port) {
  if (process.platform === 'win32') {
    const fallback = spawnSync('netstat.exe', ['-ano', '-p', 'tcp'], { encoding: 'utf8', timeout: 3000, windowsHide: true });
    return parseNetstatPids(fallback.stdout ?? '', port);
  }
  const result = spawnSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8', timeout: 3000 });
  return String(result.stdout ?? '').split(/\s+/).map(Number).filter(Number.isInteger);
}

function processDetails(pid) {
  if (process.platform === 'win32') {
    const script = `$p = Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}'; if ($p) { [pscustomobject]@{ name = $p.Name; commandLine = $p.CommandLine } | ConvertTo-Json -Compress }`;
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', timeout: 3000, windowsHide: true });
    try { return JSON.parse(String(result.stdout ?? '').trim()); } catch {
      const fallback = spawnSync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 3000, windowsHide: true });
      const match = String(fallback.stdout ?? '').match(/^"([^"]+)"/m);
      return match ? { name: match[1], commandLine: '' } : null;
    }
  }
  try {
    const result = spawnSync('ps', ['-p', String(pid), '-o', 'comm=,args='], { encoding: 'utf8', timeout: 3000 });
    const value = String(result.stdout ?? '').trim();
    return value ? { name: value.split(/\s+/)[0], commandLine: value } : null;
  } catch { return null; }
}

function stopVerifiedStaleProcess(pid, details, service, verifiedByHealth = false) {
  if (!verifiedByHealth && (!details || !isManagedLab5Process(details.commandLine, service))) return false;
  try {
    process.kill(pid, 'SIGTERM');
    say(`Stopped stale Lab 5 ${service} process PID ${pid}; ${verifiedByHealth ? 'its local health fingerprint matched this application.' : 'process ownership matched this workspace.'}`);
    return true;
  } catch {
    say(`Could not stop verified stale Lab 5 ${service} PID ${pid}; no other process was touched.`);
    return false;
  }
}

async function settlePort(port, service) {
  const pids = listeningPids(port);
  if (!pids.length && await portIsFree(port)) {
    say(`Port ${port}: available for the Lab 5 ${service}.`);
    return true;
  }
  const health = service === 'backend'
    ? await fetchJson(`${API_URL}/api/health`)
    : await fetchJson(`${FRONTEND_URL}/__lab5/health`);
  const recognizedService = service === 'backend'
    ? health.body?.service === 'himass-telemetry-api'
    : health.body?.service === 'uit-s3t-lab5-vite';
  const isExpected = service === 'backend'
    ? health.body?.service === 'himass-telemetry-api'
      && health.body?.runtime?.demoProtocol === 1
      && health.body?.features?.syntheticTestEndorsements === true
      && health.body?.database?.connected !== undefined
    : health.body?.service === 'uit-s3t-lab5-vite'
      && health.body?.protocol === 1
      && health.body?.development === true
      && health.body?.features?.syntheticTestEndorsements === true;
  if (isExpected) {
    say(`Port ${port}: matching local ${service} service already running; reusing it.`);
    return true;
  }
  if (recognizedService) say(`Stale Lab 5 ${service} configuration detected on port ${port}; checking whether its process can be safely identified.`);

  if (!pids.length) {
    say(`Port ${port}: occupied, but its owner could not be identified. No process was stopped.`);
    return false;
  }
  let allCleared = true;
  for (const pid of pids) {
    const details = processDetails(pid);
    const verifiedByCommand = details && isManagedLab5Process(details.commandLine, service);
    if (!verifiedByCommand && !recognizedService) {
      say(`Port ${port}: blocked by PID ${pid}${details?.name ? ` (${details.name})` : ''}; it is not verified as this Lab 5 ${service}. No process was stopped.`);
      allCleared = false;
      continue;
    }
    if (!stopVerifiedStaleProcess(pid, details, service, !verifiedByCommand && recognizedService)) allCleared = false;
  }
  if (!allCleared) return false;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (await portIsFree(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  say(`Port ${port}: the verified stale Lab 5 process did not release it within 5 seconds.`);
  return false;
}

function startService(label, cwd, args, env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit', windowsHide: false });
  startedChildren.push({ label, child });
  child.once('error', () => say(`${label}: process could not start (check the local Node dependencies).`));
  child.once('exit', (code, signal) => {
    if (!shuttingDown) say(`${label}: process exited (${signal ?? `code ${code ?? 'unknown'}`}).`);
  });
  say(`${label}: starting with workspace-local Node entrypoint.`);
  return child;
}

function compileBackend(env) {
  const tscCli = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  say('Backend: compiling TypeScript to the existing workspace dist folder before startup.');
  const result = spawnSync(process.execPath, [tscCli, '-p', 'tsconfig.json'], {
    cwd: BACKEND, env, stdio: 'inherit', timeout: 30000,
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    say('Backend compile failed; the server was not started.');
    return false;
  }
  return true;
}

async function waitForApi(timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  let last = 'not-ready';
  while (Date.now() < end) {
    const result = await fetchJson(`${API_URL}/api/health`);
    if (result.body?.service === 'himass-telemetry-api' && result.body?.runtime?.demoProtocol === 1) {
      if (result.body.features?.syntheticTestEndorsements !== true) return { ready: false, featureEnabled: false, issue: 'backend-test-mode-off' };
      if (result.body.database?.connected !== true) {
        last = result.body.database?.state === 'disconnected' ? 'mongodb-disconnected' : 'mongodb-not-connected';
        if (last === 'mongodb-disconnected') return { ready: false, featureEnabled: true, issue: last };
      }
      else {
        const reels = await fetchJson(`${API_URL}/api/v2/reels?limit=1`);
        if (reels.response?.ok && Array.isArray(reels.body?.items)) return { ready: true, featureEnabled: true, health: result.body };
        last = 'reels-api-not-ready';
      }
    }
    if (startedChildren.some(({ label, child }) => label === 'Backend' && child.exitCode !== null)) return { ready: false, issue: 'backend-exited' };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return { ready: false, featureEnabled: last === 'mongodb-not-connected' || last === 'reels-api-not-ready', issue: last };
}

async function waitForFrontend(timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const capability = await fetchJson(`${FRONTEND_URL}/__lab5/health`);
    const page = await fetchJson(FRONTEND_URL);
    if (capability.body?.service === 'uit-s3t-lab5-vite' && capability.body.protocol === 1 && capability.body.development === true
      && capability.body.features?.syntheticTestEndorsements === true
      && page.response?.ok) return { ready: true };
    if (startedChildren.some(({ label, child }) => label === 'Frontend' && child.exitCode !== null)) return { ready: false, issue: 'frontend-exited' };
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return { ready: false, issue: 'vite-capability-not-ready' };
}

function openBrowser() {
  if (process.platform === 'win32') {
    const result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `start "" "${FRONTEND_URL}"`], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    say(result.status === 0 ? `Browser opened at ${FRONTEND_URL}.` : `Browser could not be opened automatically. Visit ${FRONTEND_URL}.`);
    return;
  }
  const command = process.platform === 'darwin' ? 'open' : 'xdg-open';
  const browser = spawn(command, [FRONTEND_URL], { detached: true, stdio: 'ignore' });
  browser.once('error', () => say(`Browser could not be opened automatically. Visit ${FRONTEND_URL}.`));
  browser.unref();
  say(`Browser open requested for ${FRONTEND_URL}.`);
}

function stopStartedChildren() {
  shuttingDown = true;
  for (const { child } of startedChildren) if (child.exitCode === null) child.kill('SIGTERM');
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  const env = buildDemoEnvironment();
  say('Environment configured in memory: development mode and synthetic test votes enabled. No credentials are displayed or changed.');
  const backendAvailable = await settlePort(BACKEND_PORT, 'backend');
  const frontendAvailable = await settlePort(FRONTEND_PORT, 'frontend');
  const viteCli = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

  const currentApi = await fetchJson(`${API_URL}/api/health`);
  const apiConfigMatches = currentApi.body?.service === 'himass-telemetry-api'
    && currentApi.body?.runtime?.demoProtocol === 1
    && currentApi.body?.features?.syntheticTestEndorsements === true;
  if (backendAvailable && !apiConfigMatches) {
    if (compileBackend(env)) startService('Backend', BACKEND, [path.join(BACKEND, 'dist', 'server.js')], env);
  }
  const currentFrontend = await fetchJson(`${FRONTEND_URL}/__lab5/health`);
  const frontendConfigMatches = currentFrontend.body?.service === 'uit-s3t-lab5-vite'
    && currentFrontend.body?.protocol === 1
    && currentFrontend.body?.development === true
    && currentFrontend.body?.features?.syntheticTestEndorsements === true;
  if (frontendAvailable && !frontendConfigMatches) {
    startService('Frontend', FRONTEND, [viteCli, '--host', 'localhost', '--port', String(FRONTEND_PORT), '--strictPort'], env);
  }

  const [api, frontend] = await Promise.all([waitForApi(), waitForFrontend()]);
  if (api.ready) say('PASS API ready; MongoDB connected; reels endpoint responded; backend test capability enabled.');
  else say(`BLOCKED API/database readiness (${api.issue}); credentials and raw database errors were not displayed.`);
  if (frontend.ready) say('PASS Vite development server and frontend test capability are enabled.');
  else say(`BLOCKED frontend readiness (${frontend.issue}); verify port 5173 and the Vite process.`);
  const modeAgreement = api.featureEnabled === true && frontend.ready;
  say(`Capability agreement: ${modeAgreement ? 'PASS' : 'FAIL'} (Vite dev + frontend flag + Vite capability + backend feature flag).`);
  if (api.featureEnabled && !api.ready) say('Synthetic test votes remain disabled in the UI until MongoDB and the reels API are ready.');
  if (frontend.ready) openBrowser();
  process.exitCode = api.ready && frontend.ready ? 0 : 1;
  if (!startedChildren.length) process.exit(process.exitCode);
  else {
    say('Services remain attached to this terminal. Press Ctrl+C to stop only processes started by this command.');
    process.on('SIGINT', stopStartedChildren);
    process.on('SIGTERM', stopStartedChildren);
    await new Promise((resolve) => {
      const poll = setInterval(() => {
        if (startedChildren.every(({ child }) => child.exitCode !== null)) { clearInterval(poll); resolve(); }
      }, 250);
    });
    process.exit(process.exitCode);
  }
}
