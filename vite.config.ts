import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { env } from 'node:process'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const repositoryName = env.GITHUB_REPOSITORY?.split('/').pop()
const base =
  env.VITE_BASE_PATH ??
  (repositoryName && !repositoryName.endsWith('.github.io')
    ? `/${repositoryName}/`
    : '/')

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Family Meal Planner',
        short_name: 'Meal Planner',
        description: 'Plan family meals for the week.',
        theme_color: '#426d4c',
        background_color: '#f5f7f5',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
  },
})
