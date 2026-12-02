import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ListFilter, Search } from 'lucide-react'
import { formatarReais } from '@shared/dinheiro'
import { precoPorM2 } from '@shared/detalhe'
import { calcularItem } from '@shared/motor/item'
import type { ItemCalculado, ItemEntrada, Terceirizado } from '@shared/motor/item'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { itemDoCalculo } from '@shared/orcamento'
import type { ItemOrcamento } from '@shared/orcamento'
import { useAviso } from '../aviso'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { entradaInicial, itemVazio, montarCadastro } from '../cadastro'
import { custoBase } from '../custo'
import { Dialogo, Icone } from '../ui'
import { useBuscaProdutos, useCalculoItem } from '../useBuscaProdutos'
import { useLista } from '../useLista'
import { NadaEncontrado, Vazio } from './Estados'
import { CaixaPreco } from './DetalheCusto'
import { EncaixeSvg } from './EncaixeSvg'
import { FormularioItem } from './FormularioItem'
import { mostrarNoCelular } from '../comum'
import { usePilula } from '../movimento'
import { CampoTerceirizado } from './Terceirizado'

interface Categoria { id: number; nome: string; icone: string; ordem: number; ativo: boolean }
type Filtro = { tipo: 'cat'; nome: string } | { tipo: 'fav' } | null
/** modoPct só vale com terceirizado: aí o total sai do custo + Lucro % (precoManual null); senão é o Valor total digitado. */
interface Avulso { descricao: string; quantidade: number | null; total: number | null; terceirizado: Terceirizado | null; pct: number | null; modoPct: boolean }
const AVULSO_VAZIO: Avulso = { descricao: '', quantidade: 1, total: null, terceirizado: null, pct: null, modoPct: true }

function entradaAvulso(a: Avulso): ItemEntrada {
  const pct = a.modoPct && a.terceirizado !== null
  return {
    produtoId: null, quantidade: a.quantidade, larguraCm: null, alturaCm: null, loteQtd: null,
    acabamentos: [], instalacao: 0, arte: 0, maoDeObraPct: pct ? a.pct : null, precoAlvo: null, precoManual: pct ? null : a.total,
    cobrarChapaInteira: false, descricaoLivre: a.descricao.trim(),
    ...(a.terceirizado ? { terceirizado: a.terceirizado } : {}),
  }
}

const quebravel = (nome: string): React.ReactNode =>
  nome.split('/').map((t, i) => <Fragment key={i}>{i > 0 && <>/<wbr /></>}{t}</Fragment>)

export function AdicionarProduto({ aberto, editar, onAdicionar, onFechar }: {
  aberto: boolean; editar: ItemOrcamento | null; onAdicionar: (item: ItemOrcamento) => void; onFechar: () => void
}): React.JSX.Element | null {
  if (!aberto) return null
  return <Conteudo editar={editar} onAdicionar={onAdicionar} onFechar={onFechar} />
}

function Conteudo({ editar, onAdicionar, onFechar }: {
  editar: ItemOrcamento | null; onAdicionar: (item: ItemOrcamento) => void; onFechar: () => void
}): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista: produtos, recarregar } = useLista<Produto>(() => window.api.listarProdutos())
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: acabamentos } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const { lista: todasCategorias } = useLista<Categoria>(() => window.api.listarCategorias())
  const [config, setConfig] = useState<Config>({ valorMinimo: 0, passoArredondamento: 1 })
  const [filtro, setFiltro] = useState<Filtro>(null)
  const [modo, setModo] = useState<'produto' | 'avulso'>('produto')
  const [produto, setProduto] = useState<Produto | null>(null)
  const [valor, setValor] = useState<ItemEntrada | null>(null)
  const [avulso, setAvulso] = useState<Avulso>(AVULSO_VAZIO)
  const [foco, setFoco] = useState(0)
  const painel = useRef<HTMLDivElement>(null)
  const campoBusca = useRef<HTMLInputElement>(null)
  const segRef = usePilula<HTMLDivElement>()
  const iniciado = useRef(false)

  useEffect(() => { void chamar(window.api.lerConfig()).then((c) => { if (c) setConfig(c) }) }, [chamar])

  const categorias = useMemo(() => todasCategorias.filter((c) => c.ativo).sort((a, b) => a.ordem - b.ordem), [todasCategorias])
  const cadastro = useMemo(() => montarCadastro(materiais, acabamentos, produtos, config), [materiais, acabamentos, produtos, config])
  const entradaAv = useMemo(() => entradaAvulso(avulso), [avulso])
  const [resultado, setResultado] = useCalculoItem(modo === 'avulso' ? entradaAv : valor, cadastro)

  const filtroFn = useMemo(() => {
    if (!filtro) return undefined
    return filtro.tipo === 'fav' ? (p: Produto) => p.favorito : (p: Produto) => p.categoria === filtro.nome
  }, [filtro])

  function escolher(p: Produto): void {
    setModo('produto')
    setProduto(p)
    setValor(entradaInicial(p))
    setResultado(null)
    setFoco((n) => n + 1)
    mostrarNoCelular('.adc-det')
  }
  const { busca, setBusca, destaque, setDestaque, visiveis, tecla, refLinha } = useBuscaProdutos(produtos, escolher, filtroFn)

  // editar: abre com o produto (ou o item avulso) e os valores do item
  useEffect(() => {
    if (!editar || iniciado.current || produtos.length === 0) return
    iniciado.current = true
    const e = editar.entrada
    if (e.produtoId === null) {
      setModo('avulso')
      const t = e.terceirizado ?? null
      setAvulso({ descricao: e.descricaoLivre ?? editar.descricao, quantidade: e.quantidade, total: e.precoManual, terceirizado: t, pct: e.maoDeObraPct, modoPct: t === null || e.precoManual === null })
    } else {
      const p = produtos.find((x) => x.id === e.produtoId)
      if (!p) return
      setProduto(p)
      setValor(e)
    }
    setResultado(editar.calculado)
    setFoco((n) => n + 1)
  }, [editar, produtos, setResultado])

  // depois de escolher: foco no primeiro campo do formulário (a Quantidade)
  useEffect(() => {
    if (foco > 0) painel.current?.querySelector<HTMLElement>('input, select')?.focus()
  }, [foco])

  async function favoritar(id: number): Promise<void> {
    if (await tentar(window.api.alternarFavorito(id))) await recarregar()
  }

  const entradaAtual = modo === 'avulso' ? entradaAv : valor
  const usaPct = avulso.modoPct && avulso.terceirizado !== null
  const temItem = modo === 'avulso' || (produto !== null && valor !== null)
  const total = resultado?.total ?? null
  const porM2 = modo === 'produto' && valor ? precoPorM2(valor, total) : null
  const semDescricao = modo === 'avulso' && avulso.descricao.trim() === ''
  const terc = entradaAtual?.terceirizado ?? null
  const faltaTerc = terc === null ? null : terc.fornecedorId === 0 ? 'Escolha o fornecedor' : terc.custo > 0 ? null : 'Informe quanto o fornecedor cobrou'
  const motivo = !temItem ? null
    : semDescricao ? 'Informe a descrição'
      : total === null && resultado ? (resultado.avisos[0] ?? 'Preencha os dados do item') : faltaTerc
  const podeAdicionar = temItem && !semDescricao && total !== null && faltaTerc === null

  function adicionar(): void {
    if (!temItem || !entradaAtual || semDescricao || faltaTerc) return
    let calc: ItemCalculado
    try { calc = calcularItem(entradaAtual, cadastro) } catch (e) { calc = itemVazio([e instanceof Error ? e.message : String(e)]) }
    if (calc.total === null) { setResultado(calc); return }
    const novo = itemDoCalculo(entradaAtual, calc, modo === 'avulso' ? null : produto)
    const editouDescricao = editar !== null && editar.descricao !== editar.calculado.descricao
    onAdicionar(editar
      ? { ...novo, chave: editar.chave, ocultarUnitario: editar.ocultarUnitario, descricao: editouDescricao ? editar.descricao : novo.descricao }
      : novo)
    // editar é uma operação de um item só: fecha; novo continua aberto e volta para a busca
    if (editar) { onFechar(); return }
    setProduto(null); setValor(null); setModo('produto'); setResultado(null); setBusca('')
    setAvulso(AVULSO_VAZIO)
    campoBusca.current?.focus()
  }

  function teclaPainel(e: React.KeyboardEvent): void {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); adicionar() }
  }

  function alternarFiltro(f: Exclude<Filtro, null>): void {
    const igual = filtro !== null && filtro.tipo === f.tipo && (f.tipo === 'fav' || (filtro.tipo === 'cat' && filtro.nome === f.nome))
    setFiltro(igual ? null : f)
    setDestaque(0)
  }

  function abrirAvulso(): void {
    setModo('avulso')
    setProduto(null); setValor(null); setResultado(null)
    setFoco((n) => n + 1)
  }

  return (
    <Dialogo titulo="Adicione um produto ao orçamento" onFechar={onFechar} classe="adicionar">
      <div className="adc-cats">
        <div className="lbl">Categorias</div>
        <div className="adc-grade">
          {categorias.map((c) => {
            const ativa = filtro?.tipo === 'cat' && filtro.nome === c.nome
            return (
              <button key={c.id} type="button" className={`adc-cat${ativa ? ' ativo' : ''}`} aria-pressed={ativa}
                onClick={() => alternarFiltro({ tipo: 'cat', nome: c.nome })}>
                <span className="ic"><Icone nome={c.icone} /></span>
                <span>{quebravel(c.nome)}</span>
              </button>
            )
          })}
        </div>
        <button type="button" className={`adc-fav${filtro?.tipo === 'fav' ? ' ativo' : ''}`} aria-pressed={filtro?.tipo === 'fav'}
          onClick={() => alternarFiltro({ tipo: 'fav' })}>
          <span className="estrela on" aria-hidden>★</span> Ver favoritos
        </button>
      </div>

      <div className="adc-lista">
        <div className="adc-busca">
          <Search aria-hidden />
          <input ref={campoBusca} type="search" autoFocus={!editar} placeholder="Digite o produto que deseja buscar" aria-label="Buscar produto" title="Ctrl+F"
            value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={tecla} />
        </div>
        <div className="adc-rolagem">
          <table>
            <thead><tr><th>Produto</th><th>Categoria</th><th style={{ width: 28 }}>★</th><th className="n">$</th></tr></thead>
            <tbody>
              {visiveis.map((p, i) => (
                <tr key={p.id} ref={refLinha(i)} className={`clic${i === destaque ? ' sel' : ''}${modo === 'produto' && produto?.id === p.id ? ' esc' : ''}`}
                  aria-selected={modo === 'produto' && produto?.id === p.id}
                  onClick={() => { setDestaque(i); escolher(p) }}>
                  <td>{p.nome}</td>
                  <td className="pequeno">{p.categoria}</td>
                  <td className="estrela">
                    <button type="button" tabIndex={-1} className={p.favorito ? 'on' : ''} aria-pressed={p.favorito}
                      aria-label={`${p.favorito ? 'Desfavoritar' : 'Favoritar'} ${p.nome}`}
                      onClick={(e) => { e.stopPropagation(); void favoritar(p.id) }}>{p.favorito ? '★' : '☆'}</button>
                  </td>
                  <td className="n pequeno">{custoBase(p, materiais)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {visiveis.length === 0 && (
            busca.trim() !== ''
              ? <NadaEncontrado termo={busca} onLimpar={() => { setBusca(''); campoBusca.current?.focus() }}><button type="button" className="btn" onClick={abrirAvulso}>Item avulso</button></NadaEncontrado>
              : <Vazio pequeno icone={ListFilter} titulo="Nada com estes filtros" texto="Troque o filtro para ver outros produtos." />
          )}
        </div>
        <div className="adc-rodlista">
          <span><b>↑↓</b> navegar</span><span><b>Enter</b> escolher</span><span><b>Esc</b> fechar</span>
          <button type="button" className="link" onClick={abrirAvulso}>Item avulso (preço livre)</button>
        </div>
      </div>

      <div className="adc-det" ref={painel} onKeyDown={teclaPainel}>
        <div className="adc-form">
        {modo === 'avulso' && (
          <>
            <div>
              <div className="lbl">Item avulso</div>
              <h3>Preço livre</h3>
            </div>
            <div className="campo">
              <label htmlFor="adc-desc">Descrição</label>
              <input id="adc-desc" type="text" value={avulso.descricao} placeholder="Ex.: Arte do logotipo"
                onChange={(e) => setAvulso({ ...avulso, descricao: e.target.value })} />
            </div>
            <CampoTerceirizado valor={avulso.terceirizado} onChange={(t) => setAvulso((a) => ({
              ...a, terceirizado: t,
              // ao ligar num avulso que já tem valor digitado, mantém o Valor total (não troca o preço sem avisar)
              modoPct: a.terceirizado === null && t !== null ? a.total === null : a.modoPct,
            }))} />
            {avulso.terceirizado && (
              <div className="campo fi-como">
                <span className="rot" aria-hidden>Como definir o preço</span>
                <div ref={segRef} className="seg" role="group" aria-label="Como definir o preço">
                  <button type="button" aria-pressed={avulso.modoPct} onClick={() => setAvulso((a) => ({ ...a, modoPct: true }))}>Lucro %</button>
                  <button type="button" aria-pressed={!avulso.modoPct} onClick={() => setAvulso((a) => ({ ...a, modoPct: false }))}>Valor total</button>
                </div>
              </div>
            )}
            <div className="grade2">
              <CampoMedida rotulo="Quantidade" valor={avulso.quantidade} onChange={(v) => setAvulso((a) => ({ ...a, quantidade: v }))} />
              {!usaPct && <CampoReais rotulo="Valor total" valor={avulso.total} onChange={(v) => setAvulso((a) => ({ ...a, total: v }))} />}
              {usaPct && <CampoMedida rotulo="Lucro (%)" sufixo="%" valor={avulso.pct} dica="100" onChange={(v) => setAvulso((a) => ({ ...a, pct: v }))} />}
            </div>
          </>
        )}
        {modo === 'produto' && !(produto && valor) && (
          <div className="adc-vazio">Escolha um produto na lista para ver o preço.</div>
        )}
        {modo === 'produto' && produto && valor && (
          <>
            <div>
              <div className="lbl">{produto.origem === 'propria' ? 'Produção própria' : 'Terceirizado'}</div>
              <h3>{produto.nome}</h3>
            </div>
            <FormularioItem produto={produto} valor={valor} onChange={setValor} resultado={resultado} />
            <EncaixeSvg encaixe={resultado?.encaixe ?? null} quantidade={valor.quantidade} />
          </>
        )}
        </div>
        {temItem && (
          <div className="precobox">
            {modo === 'produto' || entradaAv.terceirizado
              ? (
                <>
                  <CaixaPreco item={resultado} />
                  {porM2 !== null && <div className="sub" data-testid="preco-m2">{formatarReais(porM2)} / m²</div>}
                </>
              )
              : (
                <div className="linha-total">
                  <span className="grande" data-testid="preco-total">{total !== null ? formatarReais(total) : '—'}</span>
                  {resultado?.unitario != null && <span className="unit">{formatarReais(resultado.unitario)} / un</span>}
                </div>
              )}
            <button type="button" className="btn prim adc-add" disabled={!podeAdicionar} onClick={adicionar}>
              {editar ? 'Salvar alterações' : 'Adicionar ao orçamento'} <span className="kbd">Enter</span>
            </button>
            {motivo && !podeAdicionar && <div className="adc-motivo" role="note">{motivo}</div>}
          </div>
        )}
      </div>
    </Dialogo>
  )
}
