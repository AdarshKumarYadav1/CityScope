#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const mobileDir = path.join(rootDir, 'mobile');
const adminDistDir = path.join(rootDir, 'admin', 'dist');
const mobileDistDir = path.join(mobileDir, 'dist');
const targetPortalDir = path.join(adminDistDir, 'portal');

function loadDotEnvIfPresent(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

const mobileEnv = loadDotEnvIfPresent(path.join(mobileDir, '.env'));
const adminEnv = loadDotEnvIfPresent(path.join(rootDir, 'admin', '.env'));

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  mobileEnv.EXPO_PUBLIC_SUPABASE_URL ||
  adminEnv.VITE_SUPABASE_URL ||
  'https://unconfigured.supabase.co';

const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  mobileEnv.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  adminEnv.VITE_SUPABASE_ANON_KEY ||
  'unconfigured';

const demoCitizenEmail =
  process.env.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL ||
  process.env.VITE_DEMO_CITIZEN_EMAIL ||
  mobileEnv.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL ||
  adminEnv.VITE_DEMO_CITIZEN_EMAIL ||
  '';

const demoCitizenPassword =
  process.env.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD ||
  process.env.VITE_DEMO_CITIZEN_PASSWORD ||
  mobileEnv.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD ||
  adminEnv.VITE_DEMO_CITIZEN_PASSWORD ||
  '';

if (!fs.existsSync(adminDistDir)) {
  console.error(`Expected admin build output at ${adminDistDir}. Run vite build first.`);
  process.exit(1);
}

if (!fs.existsSync(path.join(mobileDir, 'node_modules'))) {
  console.log('[CityScope Unified Build] Installing mobile dependencies...');
  execSync('npm ci', { cwd: mobileDir, stdio: 'inherit' });
}

console.log('[CityScope Unified Build] Exporting Expo Web Citizen Portal (/portal)...');
execSync('npx expo export --platform web', {
  cwd: mobileDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    EXPO_PUBLIC_SUPABASE_URL: supabaseUrl,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: supabaseAnonKey,
    EXPO_PUBLIC_DEMO_CITIZEN_EMAIL: demoCitizenEmail,
    EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD: demoCitizenPassword,
  },
});

if (!fs.existsSync(mobileDistDir)) {
  console.error(`Expected Expo Web output at ${mobileDistDir}`);
  process.exit(1);
}

fs.rmSync(targetPortalDir, { recursive: true, force: true });
fs.cpSync(mobileDistDir, targetPortalDir, { recursive: true });

// Align Expo Web shell HTML with ChaukasCitizen deployed fonts, favicon & warm cream surface
const portalHtmlPath = path.join(targetPortalDir, 'index.html');
if (fs.existsSync(portalHtmlPath)) {
  let html = fs.readFileSync(portalHtmlPath, 'utf8');
  const headInject =
    '<link rel="icon" type="image/png" href="/brand/chaukas-favicon.png" />' +
    '<link rel="preconnect" href="https://fonts.googleapis.com" />' +
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />' +
    '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />' +
    "<style>body{background-color:#F7F2E6;color:#303D3A;font-family:'Plus Jakarta Sans','Noto Sans Devanagari',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}</style>";

  html = html.replace(/<title>.*?<\/title>/, '<title>ChaukasCitizen — Citizen Portal</title>');
  if (!html.includes('fonts.googleapis.com')) {
    html = html.replace('</head>', `${headInject}</head>`);
  }
  fs.writeFileSync(portalHtmlPath, html, 'utf8');
}

console.log(`[CityScope Unified Build] Mounted Citizen Web Portal at ${targetPortalDir}`);
