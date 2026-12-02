import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

const raiz = createRoot(document.getElementById('root')!)
const rota = /^#(pdf-cliente|pdf-interno)=(\d+)$/.exec(window.location.hash)
const rotaPeriodo = /^#(pdf-mes|pdf-relatorio)=(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})$/.exec(window.location.hash)

async function iniciar(): Promise<void> {
  if (rotaPeriodo) {
    const periodo = { de: rotaPeriodo[2], ate: rotaPeriodo[3] }
    const { default: Pdf } = rotaPeriodo[1] === 'pdf-mes' ? await import('./pdf/PdfMes') : await import('./pdf/PdfRelatorio')
    raiz.render(<Pdf periodo={periodo} onPronto={() => window.sistema.pdfPronto()} />)
    return
  }
  if (rota) {
    // Rota do PDF: sem os estilos do app (que travam a altura da página e escondem o excedente).
    const id = Number(rota[2])
    const { default: Pdf } = rota[1] === 'pdf-interno' ? await import('./pdf/PdfInterno') : await import('./pdf/PdfCliente')
    raiz.render(<Pdf orcamentoId={id} onPronto={() => window.sistema.pdfPronto()} />)
    return
  }
  const { aplicarTema } = await import('./tema')
  aplicarTema()
  // O banco abre depois da janela (pode estar numa pasta de rede lenta): mostra o andamento enquanto isso.
  await Promise.all([import('./estilo/tokens.css'), import('./estilo/base.css'), import('./estilo/banco.css'), import('./estilo/visual.css'), import('./estilo/cadastros.css')])
  raiz.render(<main className="banco-indisp" role="status"><p className="banco-abrindo">Abrindo o banco de dados…</p></main>)
  const estado = await window.sistema.estadoBanco()
  const indisponivel = estado.ok && !estado.valor.aberto ? estado.valor : null
  await Promise.all([
    import('./estilo/tokens.css'), import('./estilo/base.css'), import('./estilo/banco.css'), import('./estilo/simulador.css'),
    import('./estilo/adicionar.css'), import('./estilo/orcamento.css'), import('./estilo/inicio.css'), import('./estilo/clientes.css'), import('./estilo/config.css'), import('./estilo/relatorios.css'), import('./estilo/visual.css'), import('./estilo/cadastros.css'),
  ])
  // Por último, depois de todos os outros: o visual "suave" vem por cima. (Se carregar antes, os estilos das telas o cobrem.)
  await import('./estilo/suave.css')
  await import('./estilo/celular.css') // só vale em tela estreita (celular)
  if (indisponivel || !estado.ok) {
    const [{ default: BancoIndisponivel }, { AvisoProvider }] = await Promise.all([import('./telas/BancoIndisponivel'), import('./aviso')])
    const caminho = indisponivel?.caminho ?? ''
    const mensagem = indisponivel?.mensagem ?? (estado.ok ? '' : estado.erro)
    const motivo = indisponivel?.motivo
    raiz.render(<StrictMode><AvisoProvider><BancoIndisponivel caminho={caminho} mensagem={mensagem} motivo={motivo} /></AvisoProvider></StrictMode>)
    return
  }
  const { default: App } = await import('./App')
  raiz.render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}

void iniciar()
