import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const out = process.argv[2];
const mobile = process.env.SAFARI_PLATFORM === 'iOS';
const root = resolve(process.env.LANDING_QA_DIST || 'dist');
const index = await readFile(join(root, 'index.html'), 'utf8');
const suite = await readFile('landing-safari-qa.js');
const catalog = JSON.parse((await readFile('landing-safari-qa.json', 'utf8')).replace(/^\uFEFF/, ''));
const base = 'http://127.0.0.1:4173';
const types = { '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp' };
const results = new Map();
const releases = { publicPage: true, applications: true, portal: true, admin: true, activation: true, students: true,
  promotions: false, commerce: false, settlements: false, certificates: true };
const fixture = { id: '357d71ee-ba83-4c19-930c-f6bf282147a1', email: 'safari-qa@example.test', aud: 'authenticated',
  role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: { full_name: 'Safari QA' },
  created_at: '2026-01-01T10:00:00Z' };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const session = { access_token: encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ sub: fixture.id, aal: 'aal1', exp }) + '.fixture',
  refresh_token: 'fixture-refresh', token_type: 'bearer', expires_at: exp, expires_in: 3600, user: fixture };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const path = url.pathname;
  const json = body => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const data = body => json({ success: true, data: body });
  if (path === '/__qa/result' && req.method === 'POST') {
    let payload = '';
    for await (const chunk of req) payload += chunk;
    const result = JSON.parse(payload);
    results.set(result.key, result);
    console.log(JSON.stringify(result));
    return json({ received: true });
  }
  if (path === '/__qa/script.js') return res.writeHead(200, { 'Content-Type': 'application/javascript' }).end(suite);
  if (path === '/__qa/frame') {
    const width = Number(url.searchParams.get('width'));
    const key = url.searchParams.get('key');
    assert.ok([320, 360, 390, 767, 768, 769, 1024, 1440, 1920].includes(width));
    const src = '/?qa=' + encodeURIComponent(key) + '&signed=' + Number(url.searchParams.get('signed') === '1') + '&width=' + width;
    return res.writeHead(200, { 'Content-Type': 'text/html' }).end(
      '<!doctype html><meta charset=utf-8><title>Safari desktop viewport</title><body style="margin:0;background:#05060a">' +
      '<iframe title="ACG Funded" style="border:0;display:block;width:' + width + 'px;height:850px" src="' + src.replaceAll('&', '&amp;') + '"></iframe>'
    );
  }
  if (path === '/api/partners/release') return data(releases);
  if (path === '/api/instant/catalog') return data(catalog);
  if (path === '/auth/v1/user') return json(fixture);
  if (path === '/auth/v1/token') return json(session);
  if (path.startsWith('/api/')) return data({});
  const asset = join(root, path);
  if (asset.startsWith(root) && (await stat(asset).catch(() => null))?.isFile()) {
    res.writeHead(200, { 'Content-Type': types[extname(asset)] ?? 'application/octet-stream' });
    return createReadStream(asset).pipe(res);
  }
  const config = JSON.stringify({ key: url.searchParams.get('qa'), width: Number(url.searchParams.get('width')) || null,
    signed: url.searchParams.get('signed') === '1', session });
  const html = index.replace('<head>', '<head><script>window.landingSafariQA=' + config +
    ';const key="sb-127-auth-token";if(landingSafariQA.signed){localStorage.setItem(key,JSON.stringify(landingSafariQA.session))}else{localStorage.removeItem(key)}</script>');
  return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html.replace('</body>', '<script src="/__qa/script.js"></script></body>'));
});
await new Promise(done => server.listen(4173, '127.0.0.1', done));

async function waitForResult(key) {
  for (let attempt = 0; attempt < 150 && !results.has(key); attempt++) await sleep(500);
  assert.ok(results.has(key), 'Native Safari did not return results for ' + key);
  return results.get(key);
}

const exec = (command, args) => execFileSync(command, args, { encoding: 'utf8', timeout: 180000 });
const execAsync = promisify(execFile);
let driver;
let sessionPath;
async function webdriver(path, method = 'GET', body, timeout = 30000) {
  const response = await fetch('http://127.0.0.1:4444' + path, { method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(timeout) });
  const result = await response.json();
  assert.ok(response.ok, JSON.stringify(result));
  return result.value;
}

async function startSafari(capabilities) {
  try { exec('/usr/bin/safaridriver', ['--enable']); }
  catch { exec('sudo', ['-n', '/usr/bin/safaridriver', '--enable']); }
  driver = spawn('/usr/bin/safaridriver', ['-p', '4444'], { stdio: 'inherit' });
  for (let attempt = 0; attempt < 30; attempt++) {
    if (await webdriver('/status').then(() => true, () => false)) break;
    await sleep(500);
  }
  const active = await webdriver('/session', 'POST', { capabilities: { alwaysMatch: capabilities } }, 120000);
  console.log('Native Safari capabilities', JSON.stringify(active.capabilities));
  assert.match(active.capabilities.browserName, /^safari$/i);
  sessionPath = '/session/' + active.sessionId;
}

try {
  if (process.env.SAFARI_PLATFORM === 'serve') {
    console.log('Safari fixture server ready');
    await new Promise(done => process.once('SIGINT', done));
  } else if (mobile) {
    const info = JSON.parse(exec('xcrun', ['simctl', 'list', 'devices', 'available', '-j']));
    const target = process.env.SAFARI_IOS_TARGET;
    const runtimes = Object.keys(info.devices).filter(key => /\.iOS-/.test(key) && (!target || key.endsWith('iOS-' + target)))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    const devices = runtimes.flatMap(runtime => info.devices[runtime].filter(item => item.name.startsWith('iPhone')).map(device => ({ ...device, runtime })));
    const device = devices.find(item => item.state === 'Booted') ?? devices.find(item => /iPhone (16|17)$/.test(item.name)) ?? devices[0];
    assert.ok(device, 'No native iPhone simulator is available');
    console.log('Native simulator', device.name, device.runtime);
    if (device.state !== 'Booted') exec('xcrun', ['simctl', 'boot', device.udid]);
    if (target) {
      exec('open', ['-gj', '-a', join(process.env.DEVELOPER_DIR, 'Applications', 'Simulator.app'), '--args', '-CurrentDeviceUDID', device.udid]);
    }
    const useDriver = process.env.SAFARI_NATIVE_DRIVER === '1';
    if (useDriver) {
      await startSafari({ browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': device.udid });
    } else {
      exec('xcrun', ['simctl', 'bootstatus', device.udid, '-b']);
    }
    for (const signed of [false, true]) {
      const key = 'ios-' + (signed ? 'signed-in' : 'signed-out');
      const url = base + '/?qa=' + key + '&signed=' + Number(signed);
      const launch = useDriver
        ? webdriver(sessionPath + '/url', 'POST', { url })
        : execAsync('xcrun', ['simctl', 'openurl', device.udid, url],
          { timeout: 90000 }).catch(error => console.error('Simulator Safari launch', error.message));
      const result = await waitForResult(key);
      await launch;
      if (useDriver) {
        const screenshot = await webdriver(sessionPath + '/screenshot');
        await writeFile(join(out, key + '.png'), Buffer.from(screenshot, 'base64'));
      } else {
        await execAsync('xcrun', ['simctl', 'io', device.udid, 'screenshot', join(out, key + '.png')], { timeout: 30000 });
      }
      assert.match(result.userAgent, /iPhone.*Version\/.+Safari\//);
      assert.ok(result.viewport <= 450 && result.viewport >= 320, 'Expected a native phone viewport');
      assert.ok(result.passed, result.error);
    }
  } else {
    await startSafari({ browserName: 'safari' });
    await webdriver(sessionPath + '/window/rect', 'POST', { x: 0, y: 0, width: 1440, height: 980 });
    const failures = [];
    for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
      for (const signed of [false, true]) {
        const key = 'mac-' + width + '-' + (signed ? 'signed-in' : 'signed-out');
        await webdriver(sessionPath + '/url', 'POST', { url: base + '/__qa/frame?width=' + width + '&key=' + key + '&signed=' + Number(signed) });
        const result = await waitForResult(key);
        assert.match(result.userAgent, /Macintosh.*Version\/.+Safari\//);
        if ([320, 390, 768, 1440].includes(width)) {
          const screenshot = await webdriver(sessionPath + '/screenshot');
          await writeFile(join(out, key + '.png'), Buffer.from(screenshot, 'base64'));
        }
        if (!result.passed) failures.push(result);
      }
    }
    for (const width of [767, 768, 769]) {
      for (const signed of [false, true]) {
        const key = 'mac-top-' + width + '-' + (signed ? 'signed-in' : 'signed-out');
        await webdriver(sessionPath + '/window/rect', 'POST', { x: 0, y: 0, width, height: 980 });
        await webdriver(sessionPath + '/url', 'POST', { url: base + '/?qa=' + key + '&signed=' + Number(signed) + '&width=' + width });
        const result = await waitForResult(key);
        assert.match(result.userAgent, /Macintosh.*Version\/.+Safari\//);
        const screenshot = await webdriver(sessionPath + '/screenshot');
        await writeFile(join(out, key + '.png'), Buffer.from(screenshot, 'base64'));
        if (!result.passed) failures.push(result);
      }
    }
    assert.deepEqual(failures, [], 'Native Safari desktop failures');
  }
} finally {
  await writeFile(join(out, 'results.json'), JSON.stringify([...results.values()], null, 2));
  if (sessionPath) await webdriver(sessionPath, 'DELETE').catch(() => {});
  driver?.kill();
  server.close();
}
