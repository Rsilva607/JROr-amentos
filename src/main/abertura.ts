import { dirname, join } from 'node:path'
import type Database from 'better-sqlite3'
import type { EstadoBanco } from '@shared/api'
import { verificarAcesso } from './alcance'
import type { Acesso } from './alcance'
import { backupSincrono } from './backup'
import { ErroBanco, abrirBanco } from './db/abrir'
import { caminhoPadraoBanco, lerConfigLocalChecada } from './local'

export const MENSAGEM_CONFIG_DANIFICADA = 'A configuração deste computador (config-local.json) está danificada. Escolha o arquivo do banco de novo.'

export function mensagemErroBanco(motivo: 'inacessivel' | 'invalido' | 'versaoNova', caminho: string): string {
  if (motivo === 'inacessivel') return `Não foi possível abrir o banco de dados em ${caminho}. Verifique se o computador onde ele fica está ligado e na rede.`
  if (motivo === 'versaoNova') return 'Este banco foi atualizado por uma versão mais nova do JR Orçamentos. Instale a versão nova neste computador.'
  return `O arquivo ${caminho} não é um banco do JR Orçamentos.`
}

export interface OpcoesAbertura {
  acessar?: (caminho: string) => Promise<Acesso>
  abrir?: typeof abrirBanco
}

/**
 * Decide qual banco abrir neste computador. Antes de qualquer leitura síncrona num caminho configurado, confere
 * (com limite de tempo) se ele responde. Config danificada ou banco inalcançável: devolve o estado de erro e não
 * abre nem cria banco nenhum. Erros que não são de banco (ex.: não deu para fazer o backup antes de migrar) sobem.
 */
export async function abrirParaUso(userData: string, o: OpcoesAbertura = {}): Promise<{ db: Database.Database | null; estado: EstadoBanco }> {
  const acessar = o.acessar ?? ((c: string) => verificarAcesso(c))
  const abrir = o.abrir ?? abrirBanco
  const { config, danificada } = lerConfigLocalChecada(userData)
  if (danificada) {
    return { db: null, estado: { aberto: false, caminho: join(userData, 'config-local.json'), motivo: 'configuracao', mensagem: MENSAGEM_CONFIG_DANIFICADA } }
  }
  const caminho = config.caminhoBanco ?? caminhoPadraoBanco(userData)
  const falha = (motivo: 'inacessivel'): { db: null; estado: EstadoBanco } =>
    ({ db: null, estado: { aberto: false, caminho, motivo, mensagem: mensagemErroBanco(motivo, caminho) } })

  // Só a primeira execução (sem configuração) cria o arquivo; um caminho configurado ausente é erro, nunca um banco vazio.
  const criar = config.caminhoBanco === null
  if (!criar && (await acessar(caminho)) !== 'ok') return falha('inacessivel')

  const ladoDoBanco = dirname(caminho)
  // Pasta de backup que não responde: não trava a migração; o "antes-de-atualizar" vai ao lado do banco.
  const pastaBackup = config.pastaBackup !== null && (await acessar(config.pastaBackup)) !== 'tempo' ? config.pastaBackup : null
  try {
    const db = abrir(caminho, {
      criar,
      antesDeMigrar: (d) => {
        try { backupSincrono(d, pastaBackup ?? ladoDoBanco, 'antes-de-atualizar') } catch (e) {
          if (pastaBackup === null) throw e
          backupSincrono(d, ladoDoBanco, 'antes-de-atualizar')
        }
      }
    })
    return { db, estado: { aberto: true, caminho } }
  } catch (e) {
    if (!(e instanceof ErroBanco)) throw e
    return { db: null, estado: { aberto: false, caminho, motivo: e.motivo, mensagem: mensagemErroBanco(e.motivo, caminho) } }
  }
}
