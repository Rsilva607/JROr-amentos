import { hojeLocal, passouDaValidade } from '@shared/orcamento'
import type { ItemListaOrcamento } from '@shared/orcamento'
import type { useAviso } from './aviso'
import type { OpcoesAbrir } from './telas/Orcamentos'

/** Duplica o orçamento e abre a cópia; se o original já passou da validade, o editor avisa (a cópia nasce com a data de hoje). */
export async function duplicarEAbrir(
  chamar: ReturnType<typeof useAviso>['chamar'], o: Pick<ItemListaOrcamento, 'id' | 'data' | 'validadeDias'>,
  onAbrir: (id: number, opcoes?: OpcoesAbrir) => void,
): Promise<void> {
  const novo = await chamar(window.api.duplicarOrcamento(o.id))
  if (novo === undefined) return
  if (passouDaValidade(o, hojeLocal())) onAbrir(novo, { copiaVencida: true })
  else onAbrir(novo)
}
