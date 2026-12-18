import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { defineConfig, Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const VIRTUAL_FFMPEG_ID = 'virtual:ffmpeg-assets';
const RESOLVED_VIRTUAL_FFMPEG_ID = `\0${VIRTUAL_FFMPEG_ID}`;

function buildSingleFileFfmpegWorkerCode(rootDir: string): string {
  const ffmpegEsmDir = path.resolve(rootDir, 'node_modules/@ffmpeg/ffmpeg/dist/esm');
  const coreEsmPath = path.resolve(rootDir, 'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js');

  const constJs = fs
    .readFileSync(path.join(ffmpegEsmDir, 'const.js'), 'utf8')
    .replace(/\bexport\s+/g, '');
  const errorsJs = fs
    .readFileSync(path.join(ffmpegEsmDir, 'errors.js'), 'utf8')
    .replace(/\bexport\s+/g, '');
  const coreJs = fs
    .readFileSync(coreEsmPath, 'utf8')
    .replace(/export\s+default\s+createFFmpegCore\s*;?\s*$/, 'self.createFFmpegCore = createFFmpegCore;');

  const workerJs = fs
    .readFileSync(path.join(ffmpegEsmDir, 'worker.js'), 'utf8')
    .replace(/import\s*\{[^}]*\}\s*from\s*["']\.\/const\.js["'];?/g, '')
    .replace(/import\s*\{[^}]*\}\s*from\s*["']\.\/errors\.js["'];?/g, '')
    .replace('const load = async ({ coreURL: _coreURL, wasmURL: _wasmURL, workerURL: _workerURL, }) => {', `const load = async ({ coreURL: _coreURL, wasmURL: _wasmURL, workerURL: _workerURL, }) => {
    const first = !ffmpeg;
    const coreURL = _coreURL || "ffmpeg-core.js";
    const wasmURL = _wasmURL ? _wasmURL : coreURL.replace(/.js$/g, ".wasm");
    const workerURL = _workerURL ? _workerURL : coreURL.replace(/.js$/g, ".worker.js");
    ffmpeg = await self.createFFmpegCore({
        mainScriptUrlOrBlob: \`\${coreURL}#\${btoa(JSON.stringify({ wasmURL, workerURL }))}\`,
    });
    ffmpeg.setLogger((data) => self.postMessage({ type: FFMessageType.LOG, data }));
    ffmpeg.setProgress((data) => self.postMessage({
        type: FFMessageType.PROGRESS,
        data,
    }));
    return first;
};
const _unusedLoad = async ({ coreURL: _coreURL, wasmURL: _wasmURL, workerURL: _workerURL, }) => {`);

  return `${constJs}\n${errorsJs}\n${coreJs}\n${workerJs}`;
}

function ffmpegSinglefilePlugin(isBuild: boolean, rootDir: string): Plugin {
  return {
    name: 'ffmpeg-singlefile-assets',
    resolveId(id) {
      if (id === VIRTUAL_FFMPEG_ID) {
        return RESOLVED_VIRTUAL_FFMPEG_ID;
      }
      return null;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_FFMPEG_ID) {
        return null;
      }
      if (!isBuild) {
        return [
          'export const isSingleFile = false;',
          'export const workerCode = "";',
          'export const wasmGzipBase64 = "";',
        ].join('\n');
      }

      const workerCode = buildSingleFileFfmpegWorkerCode(rootDir);
      const wasmPath = path.resolve(
        rootDir,
        'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm'
      );
      const wasmBuffer = fs.readFileSync(wasmPath);
      const wasmGzipBase64 = zlib.gzipSync(wasmBuffer, { level: 9 }).toString('base64');

      return [
        'export const isSingleFile = true;',
        `export const workerCode = ${JSON.stringify(workerCode)};`,
        `export const wasmGzipBase64 = ${JSON.stringify(wasmGzipBase64)};`,
      ].join('\n');
    },
    transform(code, id) {
      if (!isBuild) return null;
      if (id.replace(/\\/g, '/').endsWith('@ffmpeg/ffmpeg/dist/esm/classes.js')) {
        // Prevent Vite/Rolldown from emitting a separate worker-*.js chunk in singlefile builds.
        return code.replace(
          /new Worker\(new URL\("\.\/worker\.js",\s*import\.meta\.url\),\s*\{\s*type:\s*"module",?\s*\}\)/g,
          'null'
        );
      }
      return null;
    },
  };
}

export default defineConfig(({ command }) => {
  const isBuild = command === 'build';
  const rootDir = import.meta.dirname;
  const pkg = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'package.json'), 'utf8')
  ) as { version?: string };
  const appVersion = pkg.version || '1.1.1';

  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      ffmpegSinglefilePlugin(isBuild, rootDir),
      ...(isBuild ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
    ],
    build: {
      copyPublicDir: false,
      assetsInlineLimit: 100_000_000,
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    optimizeDeps: {
      exclude: ['@ffmpeg/ffmpeg'],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
