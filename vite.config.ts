import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 产物为单个 index.html，可双击打开或放到任意静态托管
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { target: 'es2020' },
});
