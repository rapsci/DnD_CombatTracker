import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // relative Pfade, damit der Build später auch unter GitHub Pages läuft
  base: './',
  plugins: [react()],
})
