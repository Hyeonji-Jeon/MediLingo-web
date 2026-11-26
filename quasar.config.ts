import { defineConfig } from '#q-app/wrappers'
import { devServer } from './vite.config'

export default defineConfig(() => ({
  build: { vueRouterMode: 'history' },
  sourceFiles: {
    rootComponent: 'src/Root.vue',
    router: 'src/main',
  },
  devServer,
}))
