// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';

// URL pública do site (canonical, sitemap, Open Graph e Schema).
// Na Cloudflare, defina SITE_URL em "Build variables" ou troque o valor padrão abaixo.
const SITE_URL = process.env.SITE_URL || 'https://www.microbit.com.br';

export default defineConfig({
  site: SITE_URL,
  output: 'server',
  adapter: cloudflare({
    imageService: 'passthrough', // o site não usa otimização de imagens
  }),
  session: false, // não usamos sessões (evita criar um KV extra na Cloudflare)
  trailingSlash: 'never',
  compressHTML: true,
  security: { checkOrigin: true },
  vite: { plugins: [tailwindcss()] },
});
