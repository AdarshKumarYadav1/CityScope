import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '../../admin/node_modules/@supabase/supabase-js/dist/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const out = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

const adminEnv = loadEnvFile(path.join(rootDir, 'admin', '.env'));
const loginEnv = loadEnvFile(path.join(__dirname, '.test-login'));

const SUPABASE_URL = process.env.SUPABASE_URL || adminEnv.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || adminEnv.VITE_SUPABASE_ANON_KEY;
const TEST_EMAIL = process.env.TEST_EMAIL || loginEnv.TEST_EMAIL;
const TEST_PASSWORD = process.env.TEST_PASSWORD || loginEnv.TEST_PASSWORD;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing SUPABASE_URL / SUPABASE_ANON_KEY (or admin/.env).');
  process.exit(1);
}
if (!TEST_EMAIL || !TEST_PASSWORD) {
  console.error('Missing TEST_EMAIL / TEST_PASSWORD in supabase/tests/.test-login.');
  process.exit(1);
}

const fnUrl = `${SUPABASE_URL}/functions/v1/reverse-geocode`;

async function callFn(token, body) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(fnUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

async function main() {
  // 1. No token -> 401
  const noAuth = await callFn(null, { latitude: 23.2332, longitude: 77.4343 });
  console.log('1. No token status:', noAuth.status, '(expected 401)');
  if (noAuth.status !== 401) throw new Error(`Expected 401, got ${noAuth.status}`);

  // Sign in with test account
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
  });
  if (authErr || !authData.session) {
    throw new Error(`Test login failed: ${authErr?.message}`);
  }
  const token = authData.session.access_token;

  // 2. Bad coordinates -> 400
  const bad1 = await callFn(token, { latitude: 999, longitude: 77.4 });
  const bad2 = await callFn(token, { latitude: 'abc', longitude: 77.4 });
  console.log('2. Bad coordinates statuses:', bad1.status, bad2.status, '(expected 400, 400)');
  if (bad1.status !== 400 || bad2.status !== 400) {
    throw new Error(`Expected 400 for invalid coords, got ${bad1.status}, ${bad2.status}`);
  }

  // 3. 5 parallel requests for 5 distinct Bhopal points
  const fivePoints = [
    { name: 'MP Nagar Zone 1', latitude: 23.2332, longitude: 77.4343 },
    { name: 'Arera Colony', latitude: 23.2156, longitude: 77.4305 },
    { name: 'Habibganj', latitude: 23.2286, longitude: 77.4388 },
    { name: 'Peer Gate / Old City', latitude: 23.2599, longitude: 77.4026 },
    { name: 'Kolar Road', latitude: 23.1842, longitude: 77.4195 },
  ];

  console.log('3. Sending 5 parallel requests...');
  const parallelResults = await Promise.all(
    fivePoints.map(async (p) => {
      const r = await callFn(token, { latitude: p.latitude, longitude: p.longitude });
      return { point: p.name, ...r };
    })
  );
  for (const r of parallelResults) {
    console.log(`   ${r.point}: status=${r.status}`, r.json);
    if (r.status !== 200 || !r.json?.ok) {
      throw new Error(`Parallel request failed for ${r.point}: ${JSON.stringify(r)}`);
    }
  }

  // 4. Cache hit on exact point & within rounding precision (cache_decimals = 4)
  const hitExact = await callFn(token, { latitude: 23.2332, longitude: 77.4343 });
  const hitRounded = await callFn(token, { latitude: 23.23321, longitude: 77.43431 });
  console.log('4. Cache hit exact:', hitExact.json);
  console.log('   Cache hit within rounding:', hitRounded.json);
  if (!hitExact.json?.cached || !hitRounded.json?.cached) {
    throw new Error('Expected cached: true for exact and rounded points');
  }

  // 5. Ungeocodable point (ocean 0, 0)
  const ocean = await callFn(token, { latitude: 0, longitude: 0 });
  console.log('5. Ocean point (0, 0):', ocean.status, ocean.json);
  if (ocean.status !== 200 || ocean.json?.ok !== false || ocean.json?.location_name !== null || ocean.json?.locality !== null) {
    throw new Error(`Expected ok:false with null names for ocean point, got ${JSON.stringify(ocean)}`);
  }

  await supabase.auth.signOut();
  console.log('Edge Function checks passed! Now query geocode_cache upstream_called_at gaps via Supabase CLI.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
