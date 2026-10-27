import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './estilo/tokens.css'
import './estilo/base.css'
import './estilo/simulador.css'
import './estilo/adicionar.css'
import './estilo/orcamento.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
