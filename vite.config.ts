import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'math-input', test: /node_modules\/mathlive\// },
            { name: 'math-engine', test: /node_modules\/mathjs\// },
          ],
        },
      },
    },
  },
})
