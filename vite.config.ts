import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  server: { host: true },
  plugins: [tailwindcss(), react(), babel({ presets: [reactCompilerPreset()] })],
});
