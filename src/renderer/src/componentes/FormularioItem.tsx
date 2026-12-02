import { useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { custoAcabamento } from '@shared/detalhe'
import { sugestaoAcabamento } from '@shared/motor/item'
import type { AcabamentoEscolhido, ItemCalculado, ItemEntrada } from '@shared/motor/item'
import type { Acabamento, Material, Produto } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { useLista } from '../useLista'
import { usePilula } from '../movimento'
import { CampoTerceirizado } from './Terceirizado'

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')

/**
 * Formulário de um item: mostra só o que o produto usa. Reutilizado na janela "Adicionar produto" (Etapa 2).
 * Carrega materiais e acabamentos da API (para os lotes e os nomes dos acabamentos).
 */
export function FormularioItem({ produto, valor, onChange, resultado }: {
  produto: Produto; valor: ItemEntrada; onChange: (e: ItemEntrada) => void; resultado: ItemCalculado | null
}): React.JSX.Element {
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: todosAcabs } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const [modoAlvo, setModoAlvo] = useState(valor.precoAlvo !== null)
  const segRef = usePilula<HTMLDivElement>()
  const set = (p: Partial<ItemEntrada>): void => onChange({ ...valor, ...p })

  const matLote = useMemo(() => {
    for (const c of produto.componentes) {
      if (c.regra.tipo !== 'lote') continue
      const m = materiais.find((x) => x.id === c.materialId)
      if (m) return m
    }
    return null
  }, [produto, materiais])
  const ehLote = produto.componentes.some((c) => c.regra.tipo === 'lote')
  const lotes = matLote?.lotes ?? []

  // produto de lote: garante um lote escolhido (o primeiro) assim que os materiais chegam
  useEffect(() => {
    if (ehLote && lotes.length > 0 && !lotes.some((l) => l.quantidade === valor.loteQtd)) {
      onChange({ ...valor, loteQtd: lotes[0].quantidade, quantidade: lotes[0].quantidade })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ehLote, lotes, valor.loteQtd])

  const acabs = todosAcabs.filter((a) => produto.acabamentos.includes(a.id) && (a.ativo || valor.acabamentos.some((e) => e.acabamentoId === a.id)))
  const escolhido = (id: number): AcabamentoEscolhido | undefined => valor.acabamentos.find((e) => e.acabamentoId === id)
  function alternarAcab(id: number): void {
    set({ acabamentos: escolhido(id) ? valor.acabamentos.filter((e) => e.acabamentoId !== id) : [...valor.acabamentos, { acabamentoId: id, quantidade: null }] })
  }
  function qtdAcab(id: number, q: number | null): void {
    set({ acabamentos: valor.acabamentos.map((e) => (e.acabamentoId === id ? { ...e, quantidade: q } : e)) })
  }

  function trocarModo(alvo: boolean): void {
    setModoAlvo(alvo)
    set({ maoDeObraPct: null, precoAlvo: null })
  }

  const chapa = resultado?.encaixe?.tipo === 'chapa' || valor.cobrarChapaInteira
  const barra = valor.cobrarBarraInteira === true || produto.componentes.some((c) =>
    (c.regra.tipo === 'perimetro' || c.regra.tipo === 'estrutura') && materiais.find((m) => m.id === c.materialId)?.tipo === 'barra')
  const medidaOk = produto.pedeMedida && valor.larguraCm !== null && valor.alturaCm !== null && valor.larguraCm > 0 && valor.alturaCm > 0
  const folhas = resultado?.encaixe?.tipo === 'folha' ? (resultado.encaixe.resultado as { folhas: number }).folhas : null
  const pctAuto = resultado && resultado.total !== null ? resultado.maoDeObraPct : produto.maoDeObraPct
  const temAcabs = acabs.length > 0 || chapa || barra

  /** Cartão clicável de um acabamento/opção: o checkbox real fica escondido e o nome acessível é só o nome. */
  const cartao = (nome: string, marcado: boolean, alternar: () => void, custo: number | null = null, extra: React.ReactNode = null): React.JSX.Element => (
    <div key={nome} className={`fi-acab${marcado ? ' on' : ''}`}>
      <label>
        <input type="checkbox" className="fi-cx-real" aria-label={nome} checked={marcado} onChange={alternar} />
        <span className="fi-cx" aria-hidden>{marcado && <Check />}</span>
        <span className="fi-acab-nome">{nome}</span>
        {custo !== null && <small>+ {formatarReais(Math.round(custo))}</small>}
      </label>
      {extra}
    </div>
  )

  return (
    <div className="form-item">
      <div className="fi-etapa">
        <span className="lbl"><span className="nn">1</span>{ehLote || !produto.pedeMedida ? 'Quantidade' : 'Medidas'}</span>
        {ehLote
          ? (
            <div className="campo">
              <label htmlFor="fi-lote">Lote</label>
              <select id="fi-lote" value={valor.loteQtd ?? ''} onChange={(e) => { const q = Number(e.target.value); set({ loteQtd: q, quantidade: q }) }}>
                {lotes.map((l) => <option key={l.quantidade} value={l.quantidade}>{num(l.quantidade)} un. · {formatarReais(l.custo)}</option>)}
              </select>
            </div>
          )
          : (
            <div className={produto.pedeMedida ? 'grade3' : 'grade2'}>
              <div className="fi-un"><CampoMedida rotulo="Quantidade" sufixo="un" valor={valor.quantidade} onChange={(v) => set({ quantidade: v })} /></div>
              {produto.pedeMedida && (
                <div className="campo fi-un"><span className="rot" aria-hidden>Largura</span>
                  <CampoMedida rotulo="Largura (cm)" semRotuloVisivel sufixo="cm" valor={valor.larguraCm} onChange={(v) => set({ larguraCm: v })} /></div>
              )}
              {produto.pedeMedida && (
                <div className="campo fi-un"><span className="rot" aria-hidden>Altura</span>
                  <CampoMedida rotulo="Altura (cm)" semRotuloVisivel sufixo="cm" valor={valor.alturaCm} onChange={(v) => set({ alturaCm: v })} /></div>
              )}
            </div>
          )}
      </div>

      {temAcabs && (
        <div className="fi-etapa">
          <span className="lbl"><span className="nn">2</span>Acabamentos</span>
          <div className="fi-acabs">
            {acabs.map((a) => {
              const esc = escolhido(a.id)
              const sug = sugestaoAcabamento(a, medidaOk ? { l: valor.larguraCm as number, a: valor.alturaCm as number } : null)
              const custo = esc && resultado ? custoAcabamento(resultado, a.nome) : null
              return cartao(a.nome, !!esc, () => alternarAcab(a.id), custo, esc && sug !== null && (
                <div className="acab-qtd">
                  <CampoMedida rotulo={`Quantidade de ${a.nome}`} semRotuloVisivel valor={esc.quantidade} onChange={(v) => qtdAcab(a.id, v)} dica={String(sug)} />
                  <span className="sub">{a.cobranca === 'metro_largura' ? 'lados; vazio = sugerido' : 'vazio = sugerido'}</span>
                </div>
              ))
            })}
            {chapa && cartao('Cobrar chapa inteira', valor.cobrarChapaInteira, () => set({ cobrarChapaInteira: !valor.cobrarChapaInteira }))}
            {barra && cartao('Cobrar barra inteira', valor.cobrarBarraInteira === true, () => set({ cobrarBarraInteira: valor.cobrarBarraInteira !== true }))}
          </div>
        </div>
      )}

      <div className="fi-etapa">
        <span className="lbl"><span className="nn">{temAcabs ? 3 : 2}</span>Extras e preço</span>
        <CampoTerceirizado valor={valor.terceirizado} onChange={(t) => set({ terceirizado: t })} />
        <div className={`fi-extras${produto.temInstalacao ? ' com-inst' : ''}`}>
          {/* valores negativos não valem: baixariam o preço sem aparecer em lugar nenhum */}
          <CampoReais rotulo="Arte (R$)" valor={valor.arte} onChange={(v) => set({ arte: Math.max(0, v ?? 0) })} />
          <CampoReais rotulo="Mão de obra (R$)" valor={valor.maoDeObraValor ?? 0} onChange={(v) => set({ maoDeObraValor: Math.max(0, v ?? 0) })} />
          {produto.temInstalacao && <CampoReais rotulo="Instalação (R$)" valor={valor.instalacao} onChange={(v) => set({ instalacao: Math.max(0, v ?? 0) })} />}
          <div className="campo fi-como">
            <span className="rot" aria-hidden>Como definir o preço</span>
            <div ref={segRef} className="seg" role="group" aria-label="Como definir o preço">
              <button type="button" aria-pressed={!modoAlvo} onClick={() => trocarModo(false)}>Lucro %</button>
              <button type="button" aria-pressed={modoAlvo} onClick={() => trocarModo(true)}>Preço alvo (R$)</button>
            </div>
          </div>
        </div>
        <div className="campo fi-un fi-mo">
          <span className="rot" aria-hidden>{modoAlvo ? 'Preço alvo (R$)' : 'Lucro'}</span>
          {modoAlvo
            ? <CampoReais key="alvo" rotulo="Preço alvo (R$)" semRotuloVisivel valor={valor.precoAlvo} onChange={(v) => set({ precoAlvo: v })} />
            : <CampoMedida key="mo" rotulo="Lucro (%)" semRotuloVisivel sufixo="%" valor={valor.maoDeObraPct} onChange={(v) => set({ maoDeObraPct: v })} dica={`automático: ${num(pctAuto)}`} />}
          {modoAlvo && resultado?.total != null && <div className="sub">Equivale a {num(resultado.maoDeObraPct)}% de lucro.</div>}
        </div>
      </div>

      {resultado?.sugestaoQtd != null && folhas !== null && (
        <div className="sugestao" role="note">
          <span>{folhas === 1 ? 'Com a mesma folha' : `Com as mesmas ${folhas} folhas`} saem {resultado.sugestaoQtd}</span>
          <button type="button" className="btn peq" onClick={() => set({ quantidade: resultado.sugestaoQtd })}>Usar</button>
        </div>
      )}
    </div>
  )
}
