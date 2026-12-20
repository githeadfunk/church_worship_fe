import { defineConfig, loadEnv  } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// export default defineConfig({
//   plugins: [react()],
// })
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  console.log('MODE:', mode)
  for (const [k, v] of Object.entries(env)) {
    console.log(`${k} => ${v.slice(0, 6)}... (len: ${v.length})`)
  }
  return {
    plugins: [react()],
  }
})