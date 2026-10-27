import type { ItemEntrada } from '@shared/motor/item'

/** Gabaritos de item da spec (seção 6): única fonte, usada pelo motor sobre o seed e sobre o banco. */
export interface Gabarito { nome: string; produto: string; entrada: Partial<ItemEntrada>; total: number }

export const GABARITOS: Gabarito[] = [
  { nome: '1 cartão 4x0 1000', produto: 'Cartão 4x0', entrada: { quantidade: 1000, loteQtd: 1000 }, total: 12000 },
  { nome: '2 cartão 4x4 1000', produto: 'Cartão 4x4', entrada: { quantidade: 1000, loteQtd: 1000 }, total: 13000 },
  { nome: '3 camiseta MC 38', produto: 'Camiseta sublimação manga curta', entrada: { quantidade: 38 }, total: 190000 },
  { nome: '4 camiseta ML 9', produto: 'Camiseta sublimação manga longa', entrada: { quantidade: 9 }, total: 58500 },
  { nome: '6 placa PVC 60x40', produto: 'Placa PVC + adesivo impresso', entrada: { quantidade: 1, larguraCm: 60, alturaCm: 40 }, total: 6000 },
  { nome: '7 cavalete 70x100', produto: 'Cavalete', entrada: { quantidade: 1, larguraCm: 70, alturaCm: 100 }, total: 25000 },
  { nome: '8 cartão Canon 100', produto: 'Cartão de visita (Canon)', entrada: { quantidade: 100, larguraCm: 9, alturaCm: 5 }, total: 8000 },
  { nome: '9 adesivo contorno 50', produto: 'Adesivo com corte de contorno (Canon)', entrada: { quantidade: 50, larguraCm: 6, alturaCm: 6 }, total: 6000 },
]
