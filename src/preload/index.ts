import { contextBridge, ipcRenderer } from 'electron'
import { METODOS_REPO } from '@shared/api'
import type { Api } from '@shared/api'

const api: Record<string, (...a: unknown[]) => Promise<unknown>> = {}
for (const nome of METODOS_REPO) api[nome] = (...a) => ipcRenderer.invoke('repo:' + nome, ...a)
api.calcularItem = (e) => ipcRenderer.invoke('motor:calcularItem', e)

contextBridge.exposeInMainWorld('api', api as unknown as Api)
