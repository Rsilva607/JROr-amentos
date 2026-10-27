import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

const raiz = createRoot(document.getElementById('root')!)
const rota = /^#pdf-cliente=(\d+)$/.exec(window.location.hash)

async function iniciar(): Promise<void> {
  if (rota) {
    // Rota do PDF: sem os estilos do app (que travam a altura da página e escondem o excedente).
    const { default: PdfCliente } = await import('./pdf/PdfCliente')
    raiz.render(<PdfCliente orcamentoId={Number(rota[1])} onPronto={() => window.sistema.pdfPronto()} />)
    return
  }
  await Promise.all([
    import('./estilo/tokens.css'), import('./estilo/base.css'), import('./estilo/simulador.css'),
    import('./estilo/adicionar.css'), import('./estilo/orcamento.css'), import('./estilo/inicio.css'), import('./estilo/clientes.css'),
  ])
  const { default: App } = await import('./App')
  raiz.render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}

void iniciar()
