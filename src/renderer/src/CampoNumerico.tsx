import { useEffect, useId, useState } from 'react'

export interface PropsNumerico {
  rotulo: string
  valor: number | null
  onChange: (v: number | null) => void
  /** Texto antes/depois do campo (ex.: "cm"). */
  sufixo?: string
  prefixo?: string
  desabilitado?: boolean
  /** Esconde o rótulo (usado em tabelas); o aria-label continua. */
  semRotuloVisivel?: boolean
  /** Texto cinza quando o campo está vazio (ex.: valor automático). */
  dica?: string
}

interface Base extends PropsNumerico {
  ler: (t: string) => number | null
  formatar: (n: number) => string
}

export function CampoNumerico({ rotulo, valor, onChange, sufixo, prefixo, desabilitado, semRotuloVisivel, dica, ler, formatar }: Base): React.JSX.Element {
  const id = useId()
  const [texto, setTexto] = useState(valor === null ? '' : formatar(valor))

  // o valor mudou por fora (ex.: recarregou): reescreve o texto
  useEffect(() => {
    if (valor !== ler(texto)) setTexto(valor === null ? '' : formatar(valor))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])

  const invalido = texto.trim() !== '' && ler(texto) === null

  return (
    <div className="campo">
      {!semRotuloVisivel && <label htmlFor={id}>{rotulo}</label>}
      <div className="entrada">
        {prefixo && <span className="pre">{prefixo}</span>}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          aria-label={semRotuloVisivel ? rotulo : undefined}
          aria-invalid={invalido}
          disabled={desabilitado}
          value={texto}
          placeholder={dica}
          onChange={(e) => {
            setTexto(e.target.value)
            onChange(ler(e.target.value))
          }}
          onBlur={() => {
            const n = ler(texto)
            if (n !== null) setTexto(formatar(n))
          }}
        />
        {sufixo && <span className="pos">{sufixo}</span>}
      </div>
    </div>
  )
}
