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
  salvarPdfInterno: (id) => ipcRenderer.invoke('sistema:salvarPdfInterno', id),
  salvarPdfMes: (p) => ipcRenderer.invoke('sistema:salvarPdfMes', p),
  salvarPdfRelatorio: (p) => ipcRenderer.invoke('sistema:salvarPdfRelatorio', p),
  salvarCsv: (p) => ipcRenderer.invoke('sistema:salvarCsv', p),
  abrirWhatsapp: (url) => ipcRenderer.invoke('sistema:abrirWhatsapp', url),
  escolherAnexo: () => ipcRenderer.invoke('sistema:escolherAnexo'),
  abrirArquivo: (caminho) => ipcRenderer.invoke('sistema:abrirArquivo', caminho),
  lerAnexoImagem: (caminho) => ipcRenderer.invoke('sistema:lerAnexoImagem', caminho),
  abrirFicha: (id) => ipcRenderer.invoke('sistema:abrirFicha', id),
  pdfPronto: () => ipcRenderer.send('sistema:pdfPronto'),
  definirAlteracoes: (sujo) => ipcRenderer.send('sistema:definirAlteracoes', sujo === true),
  definirTema: (tema) => ipcRenderer.send('sistema:definirTema', tema),
  estadoBanco: () => ipcRenderer.invoke('sistema:estadoBanco'),
  tentarDeNovo: () => ipcRenderer.invoke('sistema:tentarDeNovo'),
  bancoAlcancavel: () => ipcRenderer.invoke('sistema:bancoAlcancavel'),
  escolherBanco: () => ipcRenderer.invoke('sistema:escolherBanco'),
  criarBanco: () => ipcRenderer.invoke('sistema:criarBanco'),
  infoBanco: () => ipcRenderer.invoke('sistema:infoBanco'),
  definirBackup: (c) => ipcRenderer.invoke('sistema:definirBackup', c),
  escolherPastaBackup: () => ipcRenderer.invoke('sistema:escolherPastaBackup'),
  fazerBackupAgora: () => ipcRenderer.invoke('sistema:fazerBackupAgora'),
  abrirPastaBackup: () => ipcRenderer.invoke('sistema:abrirPastaBackup'),
  restaurarBackup: () => ipcRenderer.invoke('sistema:restaurarBackup'),
  infoCelular: () => ipcRenderer.invoke('sistema:infoCelular'),
  definirCelular: (c) => ipcRenderer.invoke('sistema:definirCelular', c),
  aoAvisoSistema: (cb) => {
    const ouvinte = (_e: unknown, texto: unknown): void => { if (typeof texto === 'string') cb(texto) }
    ipcRenderer.on('sistema:aviso', ouvinte)
    return () => { ipcRenderer.removeListener('sistema:aviso', ouvinte) }
  },
}
contextBridge.exposeInMainWorld('sistema', sistema)
