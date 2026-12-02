import { useId, useRef, useState } from 'react'
import { Check, ChevronDown, Lock, Plus } from 'lucide-react'
import { normalizarBusca } from '@shared/dinheiro'
import type { Terceirizado } from '@shared/motor/item'
import { useAviso } from '../aviso'
import { CampoReais } from '../CampoReais'
import { useLista } from '../useLista'

interface Forn { id: number; nome: string; ativo: boolean }

/** Chave "Material terceirizado" que abre fornecedor e custo (só interno). Desligar tira o terceirizado do item. */
export function CampoTerceirizado({ valor, onChange }: {
  valor: Terceirizado | null | undefined; onChange: (t: Terceirizado | null) => void
}): React.JSX.Element {
  const ligado = valor != null
  const idCampos = useId()
  return (
    <div className={`terc${ligado ? ' on' : ''}`}>
      <button type="button" role="switch" aria-checked={ligado} aria-controls={idCampos} className={`chave terc-chave${ligado ? ' on' : ''}`}
        onClick={() => onChange(ligado ? null : { fornecedorId: 0, fornecedorNome: '', custo: 0 })}>
        <span className="terc-txt">Material terceirizado<small>feito fora, por um fornecedor</small></span>
        <i aria-hidden="true" />
      </button>
      <div id={idCampos} className="terc-abre" inert={!ligado}>
        <div>
          <div className="terc-campos">
            <SeletorFornecedor id={valor?.fornecedorId ?? 0} nome={valor?.fornecedorNome ?? ''}
              onEscolher={(f) => valor && onChange({ ...valor, fornecedorId: f.id, fornecedorNome: f.nome })} />
            <CampoReais rotulo="Quanto o fornecedor cobrou (R$)" valor={valor?.custo ?? null}
              onChange={(v) => valor && onChange({ ...valor, custo: Math.max(0, v ?? 0) })} />
            <span className="terc-selo"><Lock aria-hidden="true" />Só interno · o cliente não vê</span>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Botão que abre a lista de fornecedores com busca no alto; a última opção cria um fornecedor pelo nome. */
function SeletorFornecedor({ id, nome, onEscolher }: {
  id: number; nome: string; onEscolher: (f: { id: number; nome: string }) => void
}): React.JSX.Element {
  const { chamar } = useAviso()
  const { lista, recarregar } = useLista<Forn>(() => window.api.listarFornecedores())
  const [aberto, setAberto] = useState(false)
  const [criando, setCriando] = useState(false)
  const [busca, setBusca] = useState('')
  const [destaque, setDestaque] = useState(0)
  const caixa = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const idRot = useId()
  const idLista = useId()

  const todos = lista.filter((f) => f.ativo || f.id === id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const q = normalizarBusca(busca)
  const opcoes = criando ? [] : todos.filter((f) => normalizarBusca(f.nome).includes(q))
  const d = Math.min(destaque, opcoes.length) // opcoes.length = "+ Novo fornecedor"
  const nomeNovo = busca.trim()

  function abrir(): void {
    setBusca(''); setCriando(false); setDestaque(Math.max(0, todos.findIndex((f) => f.id === id))); setAberto(true)
  }
  function fechar(voltarFoco: boolean): void {
    setAberto(false)
    if (voltarFoco) botao.current?.focus()
  }
  function escolher(f: { id: number; nome: string }): void {
    onEscolher({ id: f.id, nome: f.nome })
    fechar(true)
  }
  async function criar(): Promise<void> {
    if (!nomeNovo) { setCriando(true); campo.current?.focus(); return }
    const igual = lista.find((f) => normalizarBusca(f.nome) === normalizarBusca(nomeNovo))
    if (igual) { escolher(igual); return }
    const novoId = await chamar(window.api.salvarFornecedor({ id: 0, nome: nomeNovo, ativo: true }))
    if (novoId === undefined) return
    await recarregar()
    escolher({ id: novoId, nome: nomeNovo })
  }
  function tecla(e: React.KeyboardEvent): void {
    if (e.key === 'ArrowDown') { e.preventDefault(); setDestaque(Math.min(opcoes.length, d + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setDestaque(Math.max(0, d - 1)) }
    else if (e.key === 'Enter' || e.key === 'Escape') {
      // não deixa o Enter adicionar o item nem o Esc fechar a janela
      e.preventDefault(); e.stopPropagation()
      if (e.key === 'Escape') { if (criando) setCriando(false); else fechar(true) }
      else if (d < opcoes.length) escolher(opcoes[d])
      else void criar()
    }
  }

  return (
    <div className="campo terc-forn" ref={caixa}
      onBlur={(e) => { if (aberto && !caixa.current?.contains(e.relatedTarget as Node | null)) fechar(false) }}>
      <span className="rot" id={idRot}>Fornecedor</span>
      <button ref={botao} type="button" className="terc-escolha" aria-haspopup="listbox" aria-expanded={aberto} aria-labelledby={idRot}
        onClick={() => (aberto ? fechar(false) : abrir())}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !aberto) { e.preventDefault(); abrir() } }}>
        <span className={nome ? '' : 'vazio'}>{nome || 'Escolha o fornecedor'}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      {aberto && (
        <div className="terc-pop">
          <input ref={campo} autoFocus type="text" role="combobox" aria-expanded="true" aria-controls={idLista} aria-autocomplete="list"
            aria-activedescendant={`${idLista}-${d}`} aria-label={criando ? 'Nome do novo fornecedor' : 'Buscar fornecedor'}
            placeholder={criando ? 'Nome do novo fornecedor' : 'Buscar fornecedor'} value={busca}
            onChange={(e) => { setBusca(e.target.value); setDestaque(0) }} onKeyDown={tecla} />
          {/* o foco fica no campo de busca: clicar na lista (ou na barra de rolagem) não fecha */}
          <ul id={idLista} role="listbox" aria-label="Fornecedores" onMouseDown={(e) => e.preventDefault()}>
            {opcoes.map((f, i) => (
              <li key={f.id} id={`${idLista}-${i}`} role="option" aria-selected={i === d} className={i === d ? 'sel' : ''}
                onClick={() => escolher(f)} onMouseEnter={() => setDestaque(i)}>
                <span>{f.nome}</span>{f.id === id && <Check role="img" aria-label="escolhido" />}
              </li>
            ))}
            <li id={`${idLista}-${opcoes.length}`} role="option" aria-selected={d === opcoes.length} className={`terc-novo${d === opcoes.length ? ' sel' : ''}`}
              onClick={() => void criar()} onMouseEnter={() => setDestaque(opcoes.length)}>
              <Plus aria-hidden="true" />
              <span>{nomeNovo ? `Novo fornecedor "${nomeNovo}"` : criando ? 'Digite o nome e tecle Enter' : 'Novo fornecedor'}</span>
            </li>
          </ul>
        </div>
      )}
    </div>
  )
}
