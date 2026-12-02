/** Mensagem de erro para a pessoa: o que aconteceu (título), se algo se perdeu e o que fazer (texto), e o texto técnico. */
export interface ErroAmigavel { titulo: string; texto: string; detalhes: string | null }

/** `leitura`: a falha foi só ao ler (nada que a pessoa fez se perdeu). Sem isso, não promete que nada foi perdido. */
export interface ContextoErro { leitura?: boolean }

const REDE = 'Veja se o computador onde fica o banco está ligado e se este computador está na rede da loja. Depois tente de novo.'

/** Texto técnico (código de erro, inglês do Node/SQLite) e não uma mensagem já escrita em português para a pessoa. */
export function ehTecnico(bruto: string): boolean {
  return /SQLITE_|\bE[A-Z]{3,}\b|\b[A-Z][a-zA-Z]*Error\b/.test(bruto)
    || /\b(the|is|not|cannot|could|failed|unexpected|undefined|invalid|error|of|to|at|unable|no such|denied)\b/i.test(bruto)
}

/** Troca erros técnicos (SQLite, Windows, rede) por título + texto em português; mensagens já amigáveis viram o título. */
export function traduzirErro(bruto: string, ctx: ContextoErro = {}): ErroAmigavel {
  const t = bruto.trim()
  const tecnico = (titulo: string, texto: string): ErroAmigavel => ({ titulo, texto, detalhes: t })
  const nadaPerdido = ctx.leitura ? 'Nada foi perdido, foi só a leitura que falhou. ' : ''

  if (/SQLITE_BUSY|database is locked/i.test(t)) {
    return tecnico(ctx.leitura ? 'O banco está ocupado agora' : 'Não deu para salvar agora',
      `Outro computador da loja está salvando no mesmo instante. Nada foi perdido${ctx.leitura ? '' : ': o que você fez continua aberto aqui'}. Espere uns segundos e tente de novo.`)
  }
  if (/^Banco de dados indisponível$/.test(t)) return { titulo: 'Não consegui chegar ao banco de dados', texto: nadaPerdido + REDE, detalhes: null }
  const caminhoDoBanco = /\.db\b|\\\\/.test(t)
  if (/SQLITE_CANTOPEN|unable to open database|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ENETDOWN|ECONNRESET/i.test(t)
    || (/\b(ENOENT|UNKNOWN)\b/.test(t) && caminhoDoBanco)) {
    return tecnico('Não consegui chegar ao banco de dados', nadaPerdido + REDE)
  }
  if (/\b(EACCES|EPERM)\b|permission denied|access is denied/i.test(t)) {
    return tecnico('Sem permissão para usar a pasta do banco',
      'Este computador não tem permissão na pasta compartilhada. No computador onde fica o banco, libere o acesso à pasta para este computador e tente de novo.')
  }
  if (/\bEBUSY\b|resource busy/i.test(t)) {
    return tecnico('O arquivo está em uso', 'Ele está aberto em outro programa. Feche o arquivo nesse programa e tente de novo.')
  }
  if (t === 'Não foi possível montar o PDF') {
    return { titulo: t, texto: 'O PDF demorou demais para ficar pronto. O orçamento continua salvo. Tente de novo.', detalhes: null }
  }
  if (!ehTecnico(t) && t !== '') return { titulo: t, texto: '', detalhes: null }
  return tecnico('Algo deu errado', ctx.leitura ? 'Nada foi perdido. Tente de novo.' : 'Tente de novo. Se continuar, os detalhes abaixo ajudam a descobrir o que houve.')
}
