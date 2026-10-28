import { useEffect, useMemo, useState } from 'react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { sugestaoAcabamento } from '@shared/motor/item'
import type { AcabamentoEscolhido, ItemCalculado, ItemEntrada } from '@shared/motor/item'
import type { Acabamento, Material, Produto } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { useLista } from '../useLista'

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
  const m2 = medidaOk && valor.quantidade !== null && valor.quantidade > 0
    ? ((valor.larguraCm as number) * (valor.alturaCm as number) / 10000) * valor.quantidade : 0
  const porM2 = m2 > 0 && resultado?.total != null ? Math.round(resultado.total / m2) : null
  const folhas = resultado?.encaixe?.tipo === 'folha' ? (resultado.encaixe.resultado as { folhas: number }).folhas : null
  const pctAuto = resultado && resultado.total !== null ? resultado.maoDeObraPct : produto.maoDeObraPct

  return (
    <div className="form-item">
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
            <CampoMedida rotulo="Quantidade" valor={valor.quantidade} onChange={(v) => set({ quantidade: v })} />
            {produto.pedeMedida && <CampoMedida rotulo="Largura (cm)" valor={valor.larguraCm} onChange={(v) => set({ larguraCm: v })} />}
            {produto.pedeMedida && <CampoMedida rotulo="Altura (cm)" valor={valor.alturaCm} onChange={(v) => set({ alturaCm: v })} />}
          </div>
        )}

      {(acabs.length > 0 || chapa || barra) && (
        <div className="campo">
          <span className="rot">Acabamentos</span>
          <div className="lista-acabs">
            {acabs.map((a) => {
              const esc = escolhido(a.id)
              const sug = sugestaoAcabamento(a, medidaOk ? { l: valor.larguraCm as number, a: valor.alturaCm as number } : null)
              return (
                <div key={a.id} className="acab-linha">
                  <label className="chk"><input type="checkbox" checked={!!esc} onChange={() => alternarAcab(a.id)} /> {a.nome}</label>
                  {esc && sug !== null && (
                    <div className="acab-qtd">
                      <CampoMedida rotulo={`Quantidade de ${a.nome}`} semRotuloVisivel valor={esc.quantidade} onChange={(v) => qtdAcab(a.id, v)} dica={String(sug)} />
                      <span className="sub">{a.cobranca === 'metro_largura' ? 'lados; vazio = sugerido' : 'vazio = sugerido'}</span>
                    </div>
                  )}
                </div>
              )
            })}
            {chapa && (
              <label className="chk"><input type="checkbox" checked={valor.cobrarChapaInteira} onChange={(e) => set({ cobrarChapaInteira: e.target.checked })} /> Cobrar chapa inteira</label>
            )}
            {barra && (
              <label className="chk"><input type="checkbox" checked={valor.cobrarBarraInteira === true} onChange={(e) => set({ cobrarBarraInteira: e.target.checked })} /> Cobrar barra inteira</label>
            )}
          </div>
        </div>
      )}

      <div className="grade2 fi-arte">
        <CampoReais rotulo="Arte (R$)" valor={valor.arte} onChange={(v) => set({ arte: v ?? 0 })} />
        {produto.temInstalacao && <CampoReais rotulo="Instalação (R$)" valor={valor.instalacao} onChange={(v) => set({ instalacao: v ?? 0 })} />}
      </div>

      <div className="campo fi-mo">
        <div className="mo-linha">
          <div className="seg" role="group" aria-label="Como definir o preço">
            <button type="button" aria-pressed={!modoAlvo} onClick={() => trocarModo(false)}>Mão de obra %</button>
            <button type="button" aria-pressed={modoAlvo} onClick={() => trocarModo(true)}>Preço alvo (R$)</button>
          </div>
          {modoAlvo
            ? <CampoReais key="alvo" rotulo="Preço alvo (R$)" semRotuloVisivel valor={valor.precoAlvo} onChange={(v) => set({ precoAlvo: v })} />
            : <CampoMedida key="mo" rotulo="Mão de obra (%)" semRotuloVisivel sufixo="%" valor={valor.maoDeObraPct} onChange={(v) => set({ maoDeObraPct: v })} dica={`automático: ${num(pctAuto)}`} />}
        </div>
        {modoAlvo && resultado?.total != null && <div className="sub">Equivale a {num(resultado.maoDeObraPct)}% de mão de obra.</div>}
        {porM2 !== null && <div className="sub" data-testid="preco-m2">{formatarReais(porM2)} / m²</div>}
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
