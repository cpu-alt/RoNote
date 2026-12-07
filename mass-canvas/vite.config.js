/**
 * La toile du Mass send (React Flow + composants React Flow UI) : le seul morceau de RoNote qui a
 * une étape de construction. Sortie : src/mass/flow/canvas.js et canvas.css, committés, pour que
 * `python tools/build.py` reste sans Node. Code non minifié : les stores relisent ce qu'ils publient.
 *
 *     npm run build:canvas
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('./'),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': here('./src') } },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: here('../src/mass/flow'),
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    target: 'es2022',
    cssCodeSplit: false,
    lib: { entry: here('./src/index.jsx'), formats: ['es'], fileName: () => 'canvas.js', cssFileName: 'canvas' }
  }
});
