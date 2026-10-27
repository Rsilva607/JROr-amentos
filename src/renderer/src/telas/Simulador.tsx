import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { ItemEntrada } from '@shared/motor/item'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { useAviso } from '../aviso'
import { entradaInicial, montarCadastro } from '../cadastro'
import { CaixaPreco, DetalheCusto } from '../componentes/DetalheCusto'
import { EncaixeSvg } from '../componentes/EncaixeSvg'
import { FormularioItem } from '../componentes/FormularioItem'
import { Topo } from '../ui'
import { useBuscaProdutos, useCalculoItem } from '../useBuscaProdutos'
import { useLista } from '../useLista'

export default function Simulador(): React.JSX.Element {
  const { chamar } = useAviso()
  const { lista: produtos, carregando } = useLista<Produto>(() => window.api.listarProdutos())
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: acabamentos } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const [config, setConfig] = useState<Config>({ valorMinimo: 0, passoArredondamento: 1 })
  const [produto, setProduto] = useState<Produto | null>(null)
  const [valor, setValor] = useState<ItemEntrada | null>(null)

  useEffect(() => { void chamar(window.api.lerConfig()).then((c) => { if (c) setConfig(c) }) }, [chamar])

  const cadastro = useMemo(() => montarCadastro(materiais, acabamentos, produtos, config), [materiais, acabamentos, produtos, config])
  const [resultado, setResultado] = useCalculoItem(valor, cadastro)

  function escolher(p: Produto): void {
    setProduto(p)
    setValor(entradaInicial(p))
    setResultado(null)
  }
  const { busca, setBusca, destaque, setDestaque, visiveis, tecla, refLinha } = useBuscaProdutos(produtos, escolher)

  return (
    <>
      <Topo titulo="Simulador de preço" />
      <div className="sim-grade">
        <section className="cartao sim-lista" aria-label="Produtos">
          <div className="barra">
            <div className="busca-ico">
              <Search aria-hidden />
              <input type="search" placeholder="Buscar produto…" aria-label="Buscar produto" autoFocus value={busca}
                onChange={(e) => setBusca(e.target.value)} onKeyDown={tecla} />
            </div>
          </div>
          <div className="sim-rolagem">
            <table>
              <thead><tr><th>Produto</th><th>Categoria</th><th style={{ width: 28 }}>★</th></tr></thead>
              <tbody>
                {visiveis.map((p, i) => (
                  <tr key={p.id} ref={refLinha(i)}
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
