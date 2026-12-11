import { readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';

const WIDGET_FILE = new URL('../widget/dist/engageflow.js', import.meta.url);

export default defineConfig({
  // Reads VITE_DEMO_* from the shared .env at the repository root.
  envDir: '../..',
  server: { port: 5174, strictPort: true },
  plugins: [
    {
      // A real customer loads the widget from our server. Here the dev server serves the file
      // the widget package builds, so the pages use the same <script> tag a customer would.
      name: 'serve-widget',
      configureServer(server) {
        server.middlewares.use('/engageflow.js', (_req, res) => {
          readFile(WIDGET_FILE).then(
            (file) => {
              res.setHeader('Content-Type', 'text/javascript');
              res.setHeader('Cache-Control', 'no-store');
              res.end(file);
            },
            () => {
              res.statusCode = 404;
              res.end('Widget not built yet. Run: pnpm --filter @engageflow/widget build');
            },
          );
        });
      },
    },
  ],
});
