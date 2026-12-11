import { defineConfig } from 'vitest/config';

// The widget ships as ONE classic script file (no modules), so a customer only needs
// <script src=".../engageflow.js" data-key="..." data-api="..."></script>.
export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'EngageFlow',
      formats: ['iife'],
      fileName: () => 'engageflow.js',
    },
  },
});
