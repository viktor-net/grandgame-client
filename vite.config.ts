import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Конфигурация Vite для клиента GrandGame.
 * Прокси /api перенаправляет запросы на игровой сервер, поэтому фронтенд
 * работает без CORS-настроек на бэкенде.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      /** Все запросы к /api уходят на бэкенд GrandGame Server. */
      '/api': {
        target: 'http://localhost:5035',
        changeOrigin: true,
      },
    },
  },
})
