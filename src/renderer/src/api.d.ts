import type { Api, SistemaApi } from '@shared/api'

declare global {
  interface Window {
    api: Api
    sistema: SistemaApi
  }
}

export {}
