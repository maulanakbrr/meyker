/// <reference types="vitest/config" />
import 'dotenv/config'
import path from 'path'
import { defineConfig, Plugin } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function telegramWebhookPlugin(): Plugin {
  return {
    name: 'telegram-webhook-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || ''
        if (url.startsWith('/api/advisor')) {
          if (req.method === 'POST') {
            let bodyStr = ''
            req.on('data', (chunk) => {
              bodyStr += chunk.toString()
            })
            req.on('end', async () => {
              try {
                const payload = JSON.parse(bodyStr || '{}')
                const { generateAISpendingAdvice } = await import('./src/lib/aiAdvisor')
                const advice = await generateAISpendingAdvice({
                  transactions: payload.transactions || [],
                  categories: payload.categories || [],
                  recurringRules: payload.recurringRules || [],
                  savingsGoals: payload.savingsGoals || [],
                })
                res.statusCode = 200
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify(advice))
              } catch (err: any) {
                console.error('Error in AI Advisor middleware:', err)
                res.statusCode = 500
                res.end(JSON.stringify({ error: err.message || err }))
              }
            })
            return
          }
        }
        if (url.startsWith('/api/telegram')) {
          if (req.method === 'POST') {
            let bodyStr = ''
            req.on('data', (chunk) => {
              bodyStr += chunk.toString()
            })
            req.on('end', async () => {
              try {
                const body = JSON.parse(bodyStr || '{}')
                const { handleTelegramWebhook } = await import('./src/lib/telegramBotService')
                const response = await handleTelegramWebhook(body)
                res.statusCode = response.status
                res.setHeader('Content-Type', response.contentType)
                res.end(response.body)
              } catch (err: any) {
                console.error('Error in Telegram webhook middleware:', err)
                res.statusCode = 500
                res.end(JSON.stringify({ error: err.message || err }))
              }
            })
            return
          } else {
            res.statusCode = 200
            res.setHeader('Content-Type', 'text/plain')
            res.end('Meyker Telegram Bot Webhook Endpoint Active')
            return
          }
        }
        next()
      })
    },
  }
}

export default defineConfig({
  server: {
    port: 3000,
    allowedHosts: true,
  },
  resolve: {
    tsconfigPaths: true,
    alias: {
      '@': path.resolve(__dirname, './src'),
      tslib: 'tslib/tslib.es6.mjs',
    },
  },
  plugins: [
    telegramWebhookPlugin(),
    !process.env.VITEST && tanstackStart(),
    tailwindcss(),
    viteReact(),
  ].filter(Boolean),
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    pool: 'forks',
  },
})