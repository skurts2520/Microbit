// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

// Troque pela URL real do site (usada em canonical, sitemap, Open Graph e Schema)
const SITE_URL = process.env.SITE_URL || 'https://www.microbit.com.br';

export default defineConfig({
  site: SITE_URL,
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'never',
  compressHTML: true,
  security: { checkOrigin: true },
  server: { host: true, port: 4321 },
  vite: { plugins: [tailwindcss()] },
});
