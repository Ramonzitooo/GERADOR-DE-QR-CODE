import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';

/**
 * Zero-dependency Vite plugin that inlines emitted JS and CSS assets directly into index.html
 * when `--mode singlefile` (or `SINGLE_FILE=true`), producing a 100% standalone single-file HTML bundle.
 */
function inlineSingleFilePlugin(enabled: boolean): Plugin {
  return {
    name: 'qrpro-inline-singlefile',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      if (!enabled) return;
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset') return;

      let html = String(htmlAsset.source);

      for (const [fileName, item] of Object.entries(bundle)) {
        if (fileName === 'index.html') continue;
        if (item.type === 'chunk' && fileName.endsWith('.js')) {
          const escapedName = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const scriptRegex = new RegExp(
            `<script[^>]*src=["'](?:\\/|\\.\\/)?${escapedName}["'][^>]*><\\/script>`,
            'i'
          );
          if (scriptRegex.test(html)) {
            const safeJs = item.code.replace(/<\/script/gi, '<\\/script');
            html = html.replace(
              scriptRegex,
              () => `<script type="module">\n${safeJs}\n</script>`
            );
            delete bundle[fileName];
          }
        } else if (item.type === 'asset' && fileName.endsWith('.css')) {
          const escapedName = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const cssRegex = new RegExp(
            `<link[^>]*href=["'](?:\\/|\\.\\/)?${escapedName}["'][^>]*>`,
            'i'
          );
          if (cssRegex.test(html)) {
            const safeCss = String(item.source).replace(/<\/style/gi, '<\\/style');
            html = html.replace(
              cssRegex,
              () => `<style>\n${safeCss}\n</style>`
            );
            delete bundle[fileName];
          }
        }
      }

      // Remove modulepreload links left over after inlining chunks
      html = html.replace(/<link[^>]*rel=["']modulepreload["'][^>]*>/gi, '');

      htmlAsset.source = html;
    },
  };
}

export default defineConfig(({ mode }) => {
  const isSingleFile = mode === 'singlefile' || process.env.SINGLE_FILE === 'true';
  return {
    base: './',
    plugins: [react(), tailwindcss(), inlineSingleFilePlugin(isSingleFile)],
    build: isSingleFile
      ? {
          cssCodeSplit: false,
          assetsInlineLimit: 100000000,
          rollupOptions: {
            output: {
              inlineDynamicImports: true,
            },
          },
        }
      : undefined,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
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
