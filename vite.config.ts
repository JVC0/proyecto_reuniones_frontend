import { createHmac } from 'node:crypto'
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

/**
 * Tokens para un LiveKit local arrancado con `--dev`, cuyas claves son públicas
 * (devkey / secret). Solo en `vite dev` y si no se indica otro servidor en API_URL.
 */
function devTokens(): Plugin {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return {
    name: 'dev-tokens',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/token', (req, res) => {
        const query = new URL(req.url ?? '', 'http://localhost').searchParams
        const room = query.get('room')
        const identity = query.get('identity')
        if (!room || !identity) {
          res.statusCode = 400
          return res.end()
        }
        const now = Math.floor(Date.now() / 1000)
        const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
          iss: 'devkey',
          sub: identity,
          name: identity,
          nbf: now,
          exp: now + 6 * 3600,
          video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
        })}`
        const signature = createHmac('sha256', 'secret').update(body).digest('base64url')
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ token: `${body}.${signature}` }))
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Servidor de tokens de la prueba de LiveKit. Va por el proxy porque no permite CORS.
  const { API_URL } = loadEnv(mode, process.cwd(), '');
  return {
    server: {
      host: true,
      // ngrok da https, que la cámara y el micrófono exigen fuera de localhost.
      allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app', '.ngrok.io'],
      proxy: {
        // Otro equipo de la red no llega al 127.0.0.1 de este: el navegador pide
        // /backend a esta misma dirección y vite se lo pasa al backend.
        '/backend': {
          target: 'http://127.0.0.1:8000',
          rewrite: (path) => path.replace(/^\/backend/, ''),
        },
        ...(API_URL ? { '/api': API_URL } : {}),
      },
    },
    plugins: [testCalls(), !API_URL && devTokens(), tailwindcss(), react(), babel({ presets: [reactCompilerPreset()] })],
  };
});
