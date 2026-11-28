import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fnSource = fs.readFileSync(
  path.resolve(__dirname, '..', 'functions', 'reverse-geocode', 'index.ts'),
  'utf8'
);

// Verify no console.* call logs err.message, url, or apiKey
const consoleLines = fnSource
  .split(/\r?\n/)
  .filter((line) => line.includes('console.'));

for (const line of consoleLines) {
  if (line.includes('err.message') || line.includes('apiKey') || line.includes('url') || line.includes('errSnippet')) {
    console.error('Unsafe logging detected:', line);
    process.exit(1);
  }
}

console.log('Redaction check passed: console calls =', consoleLines.length, '(no err.message, url, or apiKey logged).');
