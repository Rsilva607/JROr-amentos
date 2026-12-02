import { useState } from 'react'
import { CircleDollarSign, CircleDot, File, ListFilter, Plus, Ruler, Scan } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatarReais, normalizarBusca } from '@shared/dinheiro'
import type { Acabamento, CobrancaAcabamento } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { useAviso } from '../aviso'
import { BuscaCadastro, ChaveInativos, FiltroChips, TopoCadastro, plural } from '../componentes/Cadastros'
import { Dialogo, Selo } from '../ui'
import { useLista } from '../useLista'
import { Carregando, NadaEncontrado, Vazio } from '../componentes/Estados'

const COBRANCA: Record<CobrancaAcabamento, string> = {
  unidade: 'Por unidade',
  metro_largura: 'Por metro de largura',
  metro_contorno: 'Por metro de contorno',
  fixo: 'Valor fixo',
  folha: 'Por folha',
}

const VISUAL: Record<CobrancaAcabamento, { Icone: LucideIcon; cor: string; sufixo: string }> = {
  unidade: { Icone: CircleDot, cor: 'var(--c-suave)', sufixo: '/un' },
  metro_largura: { Icone: Ruler, cor: 'var(--m-suave)', sufixo: '/m' },
  metro_contorno: { Icone: Scan, cor: 'var(--y-suave)', sufixo: '/m' },
  fixo: { Icone: CircleDollarSign, cor: 'var(--lucro-suave)', sufixo: '' },
  folha: { Icone: File, cor: 'var(--sup)', sufixo: '/folha' },
}

// "metro" junta metro de largura e de contorno (filtro por prefixo da cobrança)
const FILTROS = [
  { id: '', rotulo: 'Todos' }, { id: 'unidade', rotulo: 'Por unidade' }, { id: 'metro', rotulo: 'Por metro' },
  { id: 'fixo', rotulo: 'Valor fixo' }, { id: 'folha', rotulo: 'Por folha' },
]

const VAZIO: Acabamento = { id: 0, nome: '', cobranca: 'unidade', custo: 0, sugestaoCadaCm: null, ativo: true, estimado: false }

export default function Acabamentos(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, carregando, recarregar } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const [edit, setEdit] = useState<Acabamento | null>(null)
  const [custo, setCusto] = useState<number | null>(null)
  const [busca, setBusca] = useState('')
  const [mostrarInativos, setMostrarInativos] = useState(false)

  const [filtro, setFiltro] = useState('')

  const q = normalizarBusca(busca)
  const visiveis = lista.filter((a) => (mostrarInativos || a.ativo) && (filtro === '' || a.cobranca.startsWith(filtro)) && normalizarBusca(a.nome).includes(q))

  function abrir(a: Acabamento): void { setEdit(a); setCusto(a.custo) }

  async function salvar(): Promise<void> {
    if (!edit || !edit.nome.trim() || custo === null) return
    const id = await chamar(window.api.salvarAcabamento({ ...edit, nome: edit.nome.trim(), custo }))
    if (id !== undefined) { setEdit(null); await recarregar() }
  }
  async function desativar(): Promise<void> {
    if (!edit) return
    if (await tentar(window.api.desativarAcabamento(edit.id))) { setEdit(null); await recarregar() }
  }

  return (
    <>
      <TopoCadastro titulo="Acabamentos" contagem={plural(lista.filter((a) => a.ativo).length, 'ativo', 'ativos')}>
        <button type="button" className="btn prim" onClick={() => abrir(VAZIO)}><Plus /> Novo acabamento</button>
      </TopoCadastro>
      <section className="cartao">
        <div className="barra cad-barra">
          <BuscaCadastro placeholder="Buscar acabamento" rotulo="Buscar acabamento" valor={busca} onChange={setBusca} />
          <FiltroChips opcoes={FILTROS} valor={filtro} onChange={setFiltro} rotulo="Filtrar por cobrança" />
          <div className="cad-dir"><ChaveInativos ligado={mostrarInativos} onChange={setMostrarInativos} /></div>
        </div>
        <div className="cad-cards">
          {visiveis.map((a) => {
            const { Icone, cor, sufixo } = VISUAL[a.cobranca]
            return (
              <button key={a.id} type="button" className={`cad-card${a.ativo ? '' : ' inativo'}`} onClick={() => abrir(a)}>
                <span className="l1">
                  <span className="ic-cel" style={{ background: cor }}><Icone aria-hidden="true" /></span>
                  <span className="cad-card-txt">
                    <b>{a.nome}</b>
                    <span className="sub">{COBRANCA[a.cobranca]}{a.estimado && <Selo>estimado</Selo>}{!a.ativo && <span className="tag">inativo</span>}</span>
                  </span>
                </span>
                <span className="cad-preco"><small>custo</small><span><b>{formatarReais(a.custo)}</b>{sufixo && <small> {sufixo}</small>}</span></span>
              </button>
            )
          })}
          <button type="button" className="cad-card cad-novo" onClick={() => abrir(VAZIO)}><Plus aria-hidden="true" />Novo acabamento</button>
        </div>
        {carregando && <Carregando />}
        {!carregando && visiveis.length === 0 && (
          busca.trim() !== ''
            ? <NadaEncontrado termo={busca} onLimpar={() => setBusca('')}><button type="button" className="btn" onClick={() => abrir(VAZIO)}><Plus /> Cadastrar acabamento</button></NadaEncontrado>
            : lista.length > 0 && <Vazio pequeno icone={ListFilter} titulo="Nada com estes filtros" texto="Troque o filtro para ver outros acabamentos." />
        )}
      </section>

      {edit && (
        <Dialogo
          titulo={edit.id ? 'Editar acabamento' : 'Novo acabamento'} onFechar={() => setEdit(null)}
          rodape={<>
            {edit.id !== 0 && edit.ativo && <button type="button" className="btn" onClick={() => void desativar()}>Desativar</button>}
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setEdit(null)}>Cancelar</button>
            <button type="button" className="btn prim" disabled={!edit.nome.trim() || custo === null} onClick={() => void salvar()}>Salvar</button>
          </>}
        >
          <div className="campo">
            <label htmlFor="ac-nome">Nome</label>
            <input id="ac-nome" type="text" value={edit.nome} autoFocus onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
          </div>
          <div className="grade3">
            <div className="campo">
              <label htmlFor="ac-cobranca">Como cobra</label>
              <select id="ac-cobranca" value={edit.cobranca} onChange={(e) => setEdit({ ...edit, cobranca: e.target.value as CobrancaAcabamento })}>
                {Object.entries(COBRANCA).map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
              </select>
            </div>
            <CampoReais rotulo="Custo" valor={custo} onChange={setCusto} />
            <CampoMedida rotulo="Sugerir a cada (cm)" sufixo="cm" valor={edit.sugestaoCadaCm} onChange={(v) => setEdit({ ...edit, sugestaoCadaCm: v })} />
          </div>
          <label className="chk"><input type="checkbox" checked={edit.estimado} onChange={(e) => setEdit({ ...edit, estimado: e.target.checked })} /> Valor estimado — conferir</label>
          {edit.id !== 0 && !edit.ativo && (
            <label className="chk"><input type="checkbox" checked={edit.ativo} onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })} /> Ativo</label>
          )}
        </Dialogo>
      )}
    </>
  )
}
