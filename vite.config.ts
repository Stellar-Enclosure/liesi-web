import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { egonFaviconPlugin } from '@stellar-enclosure/stellar-enclosure-web-shared/vite-plugin'

export default defineConfig(({ mode }) => {
  const envVars = loadEnv(mode, process.cwd(), 'VITE_')
  const configuredBase = process.env.VITE_BASE_PATH || envVars.VITE_BASE_PATH || '/liesi/'
  const basePath = configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

  return {
    base: basePath,
    plugins: [react(), egonFaviconPlugin()],
    resolve: {
      dedupe: ['react', 'react-dom', 'antd', 'react-router-dom', '@ant-design/icons'],
    },
    server: {
      host: '127.0.0.1',
      port: 18156,
      strictPort: true,
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
    },
    test: {
      environment: 'jsdom',
      fileParallelism: false,
      setupFiles: './src/test/setup.ts',
      exclude: ['node_modules/**', 'dist/**'],
    },
  }
})
