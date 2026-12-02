import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Calculator, ListFilter, Search, Tag } from 'lucide-react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { aproveitamentoPct, precoPorM2 } from '@shared/detalhe'
import type { ItemCalculado, ItemEntrada } from '@shared/motor/item'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { useAviso } from '../aviso'
import { entradaInicial, montarCadastro } from '../cadastro'
import { DetalheCusto } from '../componentes/DetalheCusto'
import { EncaixeSvg } from '../componentes/EncaixeSvg'
import { FormularioItem } from '../componentes/FormularioItem'
import { BarraDivisao } from '../componentes/Visual'
import { ICONES, Topo } from '../ui'
import { useBuscaProdutos, useCalculoItem } from '../useBuscaProdutos'
import { useLista } from '../useLista'
import { Carregando, NadaEncontrado, Vazio } from '../componentes/Estados'
import { mostrarNoCelular } from '../comum'

interface Categoria { nome: string; icone: string; ordem: number; ativo: boolean }
type Filtro = null | 'fav' | string

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')
const reais = (c: number): string => formatarNumero(c / 100, 2)

/** "Bobina 1,52 m", "Chapa 2×1 m", "Folha 33×48 cm". */
function tagMaterial(enc: ItemCalculado['encaixe']): string | null {
  if (!enc) return null
  const l = enc.material.larguraCm ?? 0
  const a = enc.material.alturaCm ?? 0
  if (enc.tipo === 'bobina') return `Bobina ${num(l / 100)} m`
  if (enc.tipo === 'chapa') return `Chapa ${num(l / 100)}×${num(a / 100)} m`
  return `Folha ${num(l)}×${num(a)} cm`
}

/** Coluna da direita: preço, por unidade / m², lucro (com a mão de obra em R$), encaixe e detalhe. */
function ColunaPreco({ valor, resultado }: { valor: ItemEntrada; resultado: ItemCalculado | null }): React.JSX.Element {
  const total = resultado?.total ?? null
  const porM2 = precoPorM2(valor, total)
  const mo = resultado && total !== null ? total - resultado.material - resultado.arte - resultado.instalacao : null
  const enc = resultado?.encaixe ?? null
  const aprov = enc ? aproveitamentoPct(valor, enc) : null
  return (
    <div className="sim-preco">
      <div className="sim-total">
        <span className="lbl">Preço para o cliente</span>
        <b data-testid="preco-total">{total !== null ? formatarReais(total) : '—'}</b>
        {total !== null && resultado?.descricao && <small>{resultado.descricao}</small>}
      </div>
      <div className="sim-unidades">
        <div><span className="lbl">Por unidade</span><b data-testid="preco-unitario">{resultado?.unitario != null && total !== null ? formatarReais(resultado.unitario) : '—'}</b></div>
        <div><span className="lbl">Por m²</span><b data-testid="preco-m2">{porM2 !== null ? formatarReais(porM2) : '—'}</b></div>
      </div>
      {resultado && mo !== null && total !== null && total > 0 && (
        <div className="sim-mo">
          <div className="l1"><span>Lucro</span><b className={mo < 0 ? 'alerta' : undefined}>{formatarReais(mo)} · {Math.round((mo / total) * 100)}% do preço</b></div>
          {mo < 0 && <small className="alerta">abaixo do custo</small>}
          <BarraDivisao legenda partes={[
            { rotulo: `Lucro ${reais(mo)}`, valor: Math.max(0, mo), cor: 'var(--lucro)' },
            { rotulo: `Material ${reais(resultado.material)}`, valor: resultado.material, cor: 'var(--c)' },
            ...(resultado.arte > 0 ? [{ rotulo: `Arte ${reais(resultado.arte)}`, valor: resultado.arte, cor: 'var(--y)' }] : []),
            ...(resultado.instalacao > 0 ? [{ rotulo: `Instalação ${reais(resultado.instalacao)}`, valor: resultado.instalacao, cor: 'var(--m)' }] : []),
          ]} />
        </div>
      )}
      <EncaixeSvg encaixe={enc} quantidade={valor.quantidade} aproveitamento={aprov} />
      {resultado && <DetalheCusto item={resultado} />}
    </div>
  )
}

export default function Simulador(): React.JSX.Element {
  const { chamar } = useAviso()
  const { lista: produtos, carregando } = useLista<Produto>(() => window.api.listarProdutos())
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: acabamentos } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const { lista: todasCategorias } = useLista<Categoria>(() => window.api.listarCategorias())
  const [config, setConfig] = useState<Config>({ valorMinimo: 0, passoArredondamento: 1 })
  const [produto, setProduto] = useState<Produto | null>(null)
  const [valor, setValor] = useState<ItemEntrada | null>(null)
  const [filtro, setFiltro] = useState<Filtro>(null)

  useEffect(() => { void chamar(window.api.lerConfig()).then((c) => { if (c) setConfig(c) }) }, [chamar])

  const cadastro = useMemo(() => montarCadastro(materiais, acabamentos, produtos, config), [materiais, acabamentos, produtos, config])
  const [resultado, setResultado] = useCalculoItem(valor, cadastro)

  const categorias = useMemo(() => todasCategorias.filter((c) => c.ativo).sort((a, b) => a.ordem - b.ordem), [todasCategorias])
  const comProduto = categorias.filter((c) => produtos.some((p) => p.ativo && p.categoria === c.nome))
  const filtroFn = useMemo(() => {
    if (filtro === null) return undefined
    return filtro === 'fav' ? (p: Produto) => p.favorito : (p: Produto) => p.categoria === filtro
  }, [filtro])
  const ordemCategoria = useCallback((a: Produto, b: Produto): number => {
    const pos = (p: Produto): number => { const i = categorias.findIndex((c) => c.nome === p.categoria); return i < 0 ? categorias.length : i }
    return pos(a) - pos(b) || a.categoria.localeCompare(b.categoria, 'pt-BR')
  }, [categorias])
  const iconeDe = (categoria: string) => ICONES[categorias.find((c) => c.nome === categoria)?.icone ?? ''] ?? Tag

  function escolher(p: Produto): void {
    setProduto(p)
    setValor(entradaInicial(p))
    setResultado(null)
    mostrarNoCelular('.sim-lista + *')
  }
  const { busca, setBusca, destaque, setDestaque, visiveis, tecla, refLinha } = useBuscaProdutos(produtos, escolher, filtroFn, ordemCategoria)

  const IconeProduto = produto ? iconeDe(produto.categoria) : Tag
  const tag = tagMaterial(resultado?.encaixe ?? null)

  return (
    <>
      <Topo titulo="Simulador de preço" />
      <div className="sim-grade">
        <section className="cartao sim-lista" aria-label="Produtos">
          <div className="barra sim-barra">
            <div className="busca-grande">
              <Search aria-hidden />
              <input type="search" placeholder="Buscar produto" aria-label="Buscar produto" title="Ctrl+F" autoFocus value={busca}
                onChange={(e) => setBusca(e.target.value)} onKeyDown={tecla} />
            </div>
            <div className="filtros sim-filtros">
              <button type="button" className={`chip${filtro === null ? ' on' : ''}`} aria-pressed={filtro === null} onClick={() => { setFiltro(null); setDestaque(0) }}>Todos</button>
              <button type="button" className={`chip${filtro === 'fav' ? ' on' : ''}`} aria-pressed={filtro === 'fav'} onClick={() => { setFiltro('fav'); setDestaque(0) }}>★ Favoritos</button>
              {comProduto.map((c) => (
                <button key={c.nome} type="button" className={`chip${filtro === c.nome ? ' on' : ''}`} aria-pressed={filtro === c.nome} onClick={() => { setFiltro(c.nome); setDestaque(0) }}>{c.nome}</button>
              ))}
            </div>
          </div>
          <div className="sim-rolagem">
            <table>
              <tbody>
                {visiveis.map((p, i) => {
                  const Icone = iconeDe(p.categoria)
                  return (
                    <Fragment key={p.id}>
                      {(i === 0 || visiveis[i - 1].categoria !== p.categoria) && (
                        <tr className="sim-grupo"><th colSpan={3} scope="colgroup">{p.categoria}</th></tr>
                      )}
                      <tr ref={refLinha(i)}
                        className={`clic${produto?.id === p.id ? ' sel' : ''}${i === destaque ? ' dest' : ''}`} aria-selected={produto?.id === p.id}
                        onClick={() => { setDestaque(i); escolher(p) }}>
                        <td className="sim-ic"><span className="ic-cel"><Icone aria-hidden /></span></td>
                        <td className="sim-nome-cel">{p.nome}</td>
                        <td className={`estrela-cel${p.favorito ? ' on' : ''}`}>{p.favorito ? '★' : '☆'}</td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            {carregando && <Carregando linhas={6} />}
            {!carregando && visiveis.length === 0 && (
              busca.trim() !== '' ? <NadaEncontrado termo={busca} onLimpar={() => setBusca('')} /> : <Vazio pequeno icone={ListFilter} titulo="Nada com estes filtros" texto="Troque o filtro para ver outros produtos." />
            )}
          </div>
          <div className="rodlista"><span><b>↑↓</b> navegar</span><span><b>Enter</b> escolher</span></div>
        </section>

        {!produto || !valor
          ? <div className="cartao sim-vazio"><Vazio icone={Calculator} titulo="Escolha um produto" texto="Clique num produto da lista para simular o preço com as medidas e a quantidade." /></div>
          : (
            <>
              <section className="cartao sim-form" aria-label="Item">
                <div className="sim-titulo">
                  <span className="ic-cel"><IconeProduto aria-hidden /></span>
                  <div>
                    <h2 className="sim-nome">{produto.nome}</h2>
                    <span className="tag">{produto.origem === 'propria' ? 'Produção própria' : 'Terceirizado'}</span>
                    {tag && <span className="tag">{tag}</span>}
                  </div>
                </div>
                <FormularioItem produto={produto} valor={valor} onChange={setValor} resultado={resultado} />
              </section>
              <ColunaPreco valor={valor} resultado={resultado} />
            </>
          )}
      </div>
    </>
  )
}
