import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const configDir = path.dirname(fileURLToPath(import.meta.url));

function servePortalHistoryFallback(): Plugin {
  return {
    name: 'cityscope-portal-preview-fallback',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? '';
        const urlPath = rawUrl.split('?')[0];
        if (urlPath === '/portal' || urlPath.startsWith('/portal/')) {
          const distRoot = path.resolve(configDir, 'dist');
          const requestedFile = path.join(distRoot, urlPath);
          if (fs.existsSync(requestedFile) && fs.statSync(requestedFile).isFile()) {
            return next();
          }
          const portalIndex = path.join(distRoot, 'portal', 'index.html');
          if (fs.existsSync(portalIndex)) {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(fs.readFileSync(portalIndex));
            return;
          }
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), servePortalHistoryFallback()],
  server: {
    proxy: {
      '/portal': {
        target: 'http://localhost:8081',
        changeOrigin: true,
      },
    },
  },
});
