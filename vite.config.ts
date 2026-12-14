import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Modo de prueba de LiveKit: llamadas abiertas, en memoria, para que los avisos y
 * la lista de "en curso" funcionen sin backend. Solo existe en `vite dev`.
 */
function testCalls(): Plugin {
  const calls = new Map<string, { code: string; expires_at?: number }>()
  return {
    name: 'test-calls',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__calls', (req, res) => {
        const reply = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }
        for (const [code, call] of calls) {
          if ((call.expires_at ?? 0) < Date.now()) calls.delete(code)
        }
        if (req.method !== 'POST') return reply(200, [...calls.values()].reverse())
        let raw = ''
        req.on('data', (chunk) => {
          raw += chunk
          if (raw.length > 10_000) req.destroy()
        })
        req.on('end', () => {
          try {
            const change = JSON.parse(raw) as { code: string }
            calls.set(change.code, { ...calls.get(change.code), ...change })
            reply(200, {})
          } catch {
            reply(400, {})
          }
        })
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Servidor de tokens de la prueba de LiveKit. Va por el proxy porque no permite CORS.
  const { API_URL } = loadEnv(mode, process.cwd(), '');
  return {
    server: { host: true, proxy: API_URL ? { '/api': API_URL } : undefined },
    plugins: [testCalls(), tailwindcss(), react(), babel({ presets: [reactCompilerPreset()] })],
  };
});
