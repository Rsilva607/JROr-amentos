import { contextBridge, ipcRenderer } from 'electron'
import { METODOS_REPO } from '@shared/api'
import type { Api, SistemaApi } from '@shared/api'

const api: Record<string, (...a: unknown[]) => Promise<unknown>> = {}
for (const nome of METODOS_REPO) api[nome] = (...a) => ipcRenderer.invoke('repo:' + nome, ...a)
api.calcularItem = (e) => ipcRenderer.invoke('motor:calcularItem', e)

contextBridge.exposeInMainWorld('api', api as unknown as Api)

// Lista fixa de métodos: nada de invoke genérico exposto ao renderer.
const sistema: SistemaApi = {
  salvarPdfCliente: (id) => ipcRenderer.invoke('sistema:salvarPdfCliente', id),
  abrirWhatsapp: (url) => ipcRenderer.invoke('sistema:abrirWhatsapp', url),
  escolherAnexo: () => ipcRenderer.invoke('sistema:escolherAnexo'),
  abrirArquivo: (caminho) => ipcRenderer.invoke('sistema:abrirArquivo', caminho),
  pdfPronto: () => ipcRenderer.send('sistema:pdfPronto'),
  definirAlteracoes: (sujo) => ipcRenderer.send('sistema:definirAlteracoes', sujo === true),
}
contextBridge.exposeInMainWorld('sistema', sistema)
