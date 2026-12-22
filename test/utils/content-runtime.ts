import { createStorage } from 'unstorage'

// Nitro provides these virtual modules when loading @nuxt/content/server.
export const highlight = undefined
const storage = createStorage()
export const useStorage = () => storage
