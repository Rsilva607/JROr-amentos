import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { normalizarBusca } from '@shared/dinheiro'
import { calcularItem } from '@shared/motor/item'
import type { ItemCalculado, ItemEntrada } from '@shared/motor/item'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { useAviso } from '../aviso'
import { entradaInicial, itemVazio, montarCadastro } from '../cadastro'
import { CaixaPreco, DetalheCusto } from '../componentes/DetalheCusto'
import { EncaixeSvg } from '../componentes/EncaixeSvg'
import { FormularioItem } from '../componentes/FormularioItem'
import { Topo } from '../ui'
import { useLista } from '../useLista'

export default function Simulador(): React.JSX.Element {
  const { chamar } = useAviso()
  const { lista: produtos, carregando } = useLista<Produto>(() => window.api.listarProdutos())
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: acabamentos } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const [config, setConfig] = useState<Config>({ valorMinimo: 0, passoArredondamento: 1 })
  const [busca, setBusca] = useState('')
  const [destaque, setDestaque] = useState(0)
  const [produto, setProduto] = useState<Produto | null>(null)
  const [valor, setValor] = useState<ItemEntrada | null>(null)
  const [resultado, setResultado] = useState<ItemCalculado | null>(null)
  const linhas = useRef<Map<number, HTMLTableRowElement>>(new Map())

  useEffect(() => { void chamar(window.api.lerConfig()).then((c) => { if (c) setConfig(c) }) }, [chamar])

  const visiveis = useMemo(() => {
    const q = normalizarBusca(busca)
    return produtos
      .filter((p) => p.ativo && (normalizarBusca(p.nome).includes(q) || normalizarBusca(p.categoria).includes(q)))
      .sort((a, b) => Number(b.favorito) - Number(a.favorito) || a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [produtos, busca])

  const cadastro = useMemo(() => montarCadastro(materiais, acabamentos, produtos, config), [materiais, acabamentos, produtos, config])

  // recalcula a cada mudança, com 150 ms de espera
  useEffect(() => {
    if (!valor) return
    const t = setTimeout(() => {
      try { setResultado(calcularItem(valor, cadastro)) } catch (e) { setResultado(itemVazio([e instanceof Error ? e.message : String(e)])) }
    }, 150)
    return () => clearTimeout(t)
  }, [valor, cadastro])

  function escolher(p: Produto): void {
    setProduto(p)
    setValor(entradaInicial(p))
    setResultado(null)
  }
  function tecla(e: React.KeyboardEvent): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const i = Math.max(0, Math.min(visiveis.length - 1, destaque + (e.key === 'ArrowDown' ? 1 : -1)))
      setDestaque(i)
      linhas.current.get(i)?.scrollIntoView?.({ block: 'nearest' })
    } else if (e.key === 'Enter' && visiveis[destaque]) {
      e.preventDefault()
      escolher(visiveis[destaque])
    }
  }

  return (
    <>
      <Topo titulo="Simulador de preço" />
      <div className="sim-grade">
        <section className="cartao sim-lista" aria-label="Produtos">
          <div className="barra">
            <div className="busca-ico">
              <Search aria-hidden />
              <input type="search" placeholder="Buscar produto…" aria-label="Buscar produto" autoFocus value={busca}
                onChange={(e) => { setBusca(e.target.value); setDestaque(0) }} onKeyDown={tecla} />
            </div>
          </div>
          <div className="sim-rolagem">
            <table>
              <thead><tr><th>Produto</th><th>Categoria</th><th style={{ width: 28 }}>★</th></tr></thead>
              <tbody>
                {visiveis.map((p, i) => (
                  <tr key={p.id} ref={(el) => { if (el) linhas.current.set(i, el); else linhas.current.delete(i) }}
                    className={`clic${produto?.id === p.id ? ' sel' : ''}${i === destaque ? ' dest' : ''}`} aria-selected={produto?.id === p.id}
                    onClick={() => { setDestaque(i); escolher(p) }}>
                    <td>{p.nome}</td>
                    <td className="sub-cel">{p.categoria}</td>
                    <td className={`estrela-cel${p.favorito ? ' on' : ''}`}>{p.favorito ? '★' : '☆'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!carregando && visiveis.length === 0 && <div className="vazio">Nenhum produto encontrado</div>}
          </div>
          <div className="rodlista"><span><b>↑↓</b> navegar</span><span><b>Enter</b> escolher</span></div>
        </section>

        <div className="sim-direita">
          {!produto || !valor
            ? <div className="cartao vazio">Escolha um produto na lista para simular o preço.</div>
            : (
              <>
                <section className="cartao sim-form" aria-label="Item">
                  <div>
                    <div className="lbl">{produto.origem === 'propria' ? 'Produção própria' : 'Terceirizado'}</div>
                    <h2 className="sim-nome">{produto.nome}</h2>
                  </div>
                  <FormularioItem produto={produto} valor={valor} onChange={setValor} resultado={resultado} />
                  <EncaixeSvg encaixe={resultado?.encaixe ?? null} quantidade={valor.quantidade} />
                  <CaixaPreco item={resultado} />
                </section>
                {resultado && <DetalheCusto item={resultado} />}
              </>
            )}
        </div>
      </div>
    </>
  )
}
