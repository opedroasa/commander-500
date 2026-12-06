import { useQueryClient } from '@tanstack/react-query'
import { Loader2, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { assinarSituacaoServidor, lerAcordandoDesde, marcarServidorRespondeu, servidorRespondendo } from '../api/cliente'
import { LogoLoja } from './Layout'

/** De quanto em quanto tempo a tela pergunta se o servidor já voltou. */
const INTERVALO_CONFERENCIA_MS = 4_000
/** Depois desse tempo, a tela sugere recarregar a página. */
const TEMPO_PARA_SUGERIR_RECARREGAR_S = 180

const doisDigitos = (n: number) => String(n).padStart(2, '0')

/**
 * Tela de espera para quando o servidor (Api) não responde: no plano grátis do Render ele desliga depois de um tempo
 * sem acessos e leva cerca de 1 minuto para ligar. Mostra um cronômetro, confere sozinha se o servidor voltou e,
 * quando volta, some e busca de novo os dados da tela. Quem a abre é o cliente da Api (api/cliente.ts).
 */
export function AvisoServidor() {
  const desde = useSyncExternalStore(assinarSituacaoServidor, lerAcordandoDesde)
  const cache = useQueryClient()
  const [agora, definirAgora] = useState(() => Date.now())
  const estavaAcordando = useRef(false)

  // Cronômetro: atualiza a cada segundo enquanto a tela está aberta.
  useEffect(() => {
    if (desde === null) return
    const relogio = window.setInterval(() => definirAgora(Date.now()), 1_000)
    return () => window.clearInterval(relogio)
  }, [desde])

  // Pergunta ao servidor se ele já voltou, uma pergunta de cada vez (o servidor ligando pode segurar a resposta).
  useEffect(() => {
    if (desde === null) return
    let ativo = true
    let espera = 0
    const conferir = async () => {
      const voltou = await servidorRespondendo()
      if (!ativo) return
      if (voltou) marcarServidorRespondeu()
      else espera = window.setTimeout(conferir, INTERVALO_CONFERENCIA_MS)
    }
    void conferir()
    return () => {
      ativo = false
      window.clearTimeout(espera)
    }
  }, [desde])

  // Quando o servidor volta (por esta tela ou por qualquer outra consulta), busca de novo o que tinha falhado.
  useEffect(() => {
    if (desde !== null) {
      estavaAcordando.current = true
    } else if (estavaAcordando.current) {
      estavaAcordando.current = false
      void cache.invalidateQueries()
    }
  }, [desde, cache])

  if (desde === null) return null

  const segundos = Math.max(0, Math.floor((agora - desde) / 1000))
  const tempo = `${doisDigitos(Math.floor(segundos / 60))}:${doisDigitos(segundos % 60)}`
  const demorando = segundos >= TEMPO_PARA_SUGERIR_RECARREGAR_S

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-zinc-950/85 p-4 backdrop-blur-sm" role="alertdialog"
      aria-modal="true" aria-labelledby="aviso-servidor-titulo" aria-describedby="aviso-servidor-texto">
      <div className="cartao w-full max-w-sm p-6 text-center shadow-2xl">
        <LogoLoja className="mx-auto size-14" />
        <h2 id="aviso-servidor-titulo" className="mt-4 text-xl font-bold text-zinc-50">O servidor está acordando</h2>
        <p id="aviso-servidor-texto" className="mt-2 text-sm text-zinc-300">
          Como o site é gratuito, o servidor desliga quando fica um tempo sem acessos. Ele já está ligando de novo, o que
          costuma levar até 1 minuto.
        </p>
        <div className="mt-5 font-display text-5xl font-bold tabular-nums text-amber-300" aria-live="off" aria-label={`Aguardando há ${segundos} segundos`}>
          {tempo}
        </div>
        <p className="mt-2 flex items-center justify-center gap-2 text-sm text-zinc-400">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> Conferindo sozinho a cada poucos segundos…
        </p>
        <p className="mt-4 text-xs text-zinc-500">Quando ele responder, esta tela some sozinha. Não precisa recarregar a página.</p>
        {demorando && (
          <div className="mt-4 border-t border-zinc-800 pt-4">
            <p className="text-sm text-zinc-300">Está demorando mais que o normal. Tente recarregar; se continuar, avise a loja.</p>
            <button type="button" className="botao-secundario mt-3" onClick={() => window.location.reload()}>
              <RotateCw className="size-4" aria-hidden /> Recarregar a página
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
