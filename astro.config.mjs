// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://price.etiel.dev',
  integrations: [react(), sitemap()],

  vite: {
    plugins: [tailwindcss()]
  },

  output: "server",
  adapter: cloudflare()
});