import { AlertTriangle, Check, ExternalLink, Flag, Handshake, LayoutGrid, Pencil, Play, Plus, Search, Shuffle, Trash2, Trophy, Undo2, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  useCriarRodada, useDecks, useDefinirParticipantes, useEncerrarRodada, useExcluirRodada, useIniciarRodada, useJogadores,
  useRegistrarColocacoesMesa, useRegistrarResultadoMesa, useRodada, useRodadasTemporada, useSortearRodada, useTrocarDeck,
} from '../../api/consultas'
import type { Deck, Mesa, Rodada } from '../../api/tipos'
import { CaixaErro, Carregando, ErroEmLinha, SeloSituacaoDeck, SeloSituacaoRodada, Vazio } from '../../componentes/comum'
import { Cronometro } from '../../componentes/Cronometro'
import { DesenhoMesa } from '../../componentes/DesenhoMesa'
import { MontagemMesas, SeletorQuemComeca } from '../../componentes/MontagemMesas'
import { ListaByes } from '../../componentes/QuadroRodada'
import { chaveBusca, formatarData, formatarDataHora, nomeComApelido, rotuloSituacaoDeck } from '../../utilitarios/formatacao'

const passos = [
  { situacao: 'Rascunho', rotulo: 'Presentes' },
  { situacao: 'Sorteada', rotulo: 'Mesas' },
  { situacao: 'EmAndamento', rotulo: 'Jogo' },
  { situacao: 'Encerrada', rotulo: 'Encerrada' },
] as const

/** Condução da rodada pelo lojista (spec 6.4): presentes → sorteio → timer → resultados → encerrar. */
export function PaginaConducaoRodada() {
  const id = Number(useParams().id)
  const rodada = useRodada(id)
  const navegar = useNavigate()
  const excluir = useExcluirRodada()
  const [editandoPresentes, definirEditandoPresentes] = useState(false)
  const [montandoMesas, definirMontandoMesas] = useState(false)

  if (rodada.isPending) return <Carregando />
  if (rodada.error) return <CaixaErro erro={rodada.error} aoTentarDeNovo={() => rodada.refetch()} />
  const r = rodada.data
  const passoAtual = passos.findIndex((p) => p.situacao === r.situacao)
  const podeExcluir = r.situacao === 'Rascunho' || r.situacao === 'Sorteada'
  const titulo = r.formatoFinalEtapa === 'MesaUnica' ? 'Mesa final' : r.etapaFinal
    ? `Mesa final · Rodada ${r.numeroNaEtapa}${r.rodadasPrevistasEtapa ? ` de ${r.rodadasPrevistasEtapa}` : ''}`
    : `Etapa ${r.numeroEtapa} · Rodada ${r.numeroNaEtapa}`
  const antesDoJogo = r.situacao === 'Rascunho' || r.situacao === 'Sorteada'

  async function confirmarExclusao() {
    if (!confirm(`Excluir a rodada ${r.numeroNaEtapa} da etapa ${r.numeroEtapa}? Os presentes e o sorteio serão perdidos.`)) return
    await excluir.mutateAsync(r.id)
    navegar('/admin')
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="font-display text-2xl font-bold text-amber-100">{titulo}</h1>
        <SeloSituacaoRodada situacao={r.situacao} />
        {r.retroativa && r.situacao !== 'Encerrada' && (
          <span className="rounded-full bg-sky-950 px-2 py-0.5 text-xs text-sky-300" title="Data passada: lance os resultados e encerre, sem timer.">retroativa</span>
        )}
        <span className="text-sm text-zinc-400">{r.nomeTemporada} · {formatarData(r.data)}</span>
        <div className="ml-auto flex gap-2">
          <Link to={`/rodadas/${r.id}`} target="_blank" className="botao-secundario botao-pequeno">
            <ExternalLink className="size-4" aria-hidden /> Tela pública
          </Link>
          {podeExcluir && (
            <button className="botao-perigo botao-pequeno" onClick={confirmarExclusao} disabled={excluir.isPending}>
              <Trash2 className="size-4" aria-hidden /> Excluir
            </button>
          )}
        </div>
      </div>
      <ErroEmLinha erro={excluir.error} />

      <ol className="mb-6 grid grid-cols-4 gap-1 text-center text-xs">
        {passos.map((passo, indice) => (
          <li
            key={passo.situacao}
            className={`rounded-lg px-1 py-2 font-medium ${
              indice < passoAtual ? 'bg-zinc-800 text-zinc-300' : indice === passoAtual ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-900 text-zinc-500'
            }`}
          >
            {indice < passoAtual && <Check className="mr-1 inline size-3" aria-hidden />}{passo.rotulo}
          </li>
        ))}
      </ol>

      {antesDoJogo && montandoMesas && (
        <MontagemMesas rodada={r} aoConcluir={() => definirMontandoMesas(false)} aoCancelar={() => definirMontandoMesas(false)} />
      )}

      {r.situacao === 'Rascunho' && !montandoMesas && (
        <EditorPresentes rodada={r} aoConcluir={() => definirEditandoPresentes(false)} aoMontarAMao={() => definirMontandoMesas(true)} />
      )}

      {r.situacao === 'Sorteada' && !montandoMesas && (editandoPresentes
        ? <EditorPresentes rodada={r} aoConcluir={() => definirEditandoPresentes(false)} aoCancelar={() => definirEditandoPresentes(false)}
            aoMontarAMao={() => { definirEditandoPresentes(false); definirMontandoMesas(true) }} />
        : r.retroativa
          // Rodada que já aconteceu: lança os resultados direto, sem timer.
          ? <PassoJogo rodada={r} aoEditarPresentes={() => definirEditandoPresentes(true)} aoMontarAMao={() => definirMontandoMesas(true)} />
          : <PassoSorteio rodada={r} aoEditarPresentes={() => definirEditandoPresentes(true)} aoMontarAMao={() => definirMontandoMesas(true)} />)}

      {(r.situacao === 'EmAndamento' || r.situacao === 'Encerrada') && <PassoJogo rodada={r} />}
    </>
  )
}

// ---------------------------------------------------------------- Passo 1: presentes + decks

function EditorPresentes({ rodada, aoConcluir, aoCancelar, aoMontarAMao }: {
  rodada: Rodada
  aoConcluir: () => void
  aoCancelar?: () => void
  /** depois de salvar os presentes, abre a montagem manual das mesas */
  aoMontarAMao: () => void
}) {
  const jogadores = useJogadores()
  const decks = useDecks()
  const definirParticipantes = useDefinirParticipantes()
  const sortear = useSortearRodada()
  const [filtro, definirFiltro] = useState('')
  // Jogador presente → deck escolhido
  const [presentes, definirPresentes] = useState<Map<number, number>>(
    () => new Map(rodada.participacoes.map((p) => [p.idJogador, p.idDeck])),
  )

  const decksPorJogador = useMemo(() => {
    const mapa = new Map<number, Deck[]>()
    for (const d of decks.data ?? []) mapa.set(d.idJogador, [...(mapa.get(d.idJogador) ?? []), d])
    return mapa
  }, [decks.data])

  if (jogadores.isPending || decks.isPending) return <Carregando />
  if (jogadores.error) return <CaixaErro erro={jogadores.error} />
  if (decks.error) return <CaixaErro erro={decks.error} />

  const busca = chaveBusca(filtro)
  const lista = jogadores.data
    .filter((j) => j.ativo || presentes.has(j.id))
    .filter((j) => !busca || chaveBusca(`${j.nome} ${j.apelido ?? ''}`).includes(busca))

  const quantidade = presentes.size
  const mesas = Math.floor(quantidade / 4)
  const byes = quantidade % 4

  function marcarOuDesmarcar(idJogador: number) {
    const novos = new Map(presentes)
    if (novos.has(idJogador)) novos.delete(idJogador)
    else {
      const decksDoJogador = decksPorJogador.get(idJogador) ?? []
      const preferido = decksDoJogador.find((d) => d.situacao === 'Aprovado') ?? decksDoJogador[0]
      if (!preferido) return
      novos.set(idJogador, preferido.id)
    }
    definirPresentes(novos)
  }

  function escolherDeck(idJogador: number, idDeck: number) {
    definirPresentes(new Map(presentes).set(idJogador, idDeck))
  }

  async function salvar(depois: 'nada' | 'sortear' | 'montar') {
    const participantes = [...presentes].map(([idJogador, idDeck]) => ({ idJogador, idDeck }))
    await definirParticipantes.mutateAsync({ idRodada: rodada.id, participantes })
    if (depois === 'sortear') await sortear.mutateAsync(rodada.id)
    aoConcluir()
    if (depois === 'montar') aoMontarAMao()
  }

  const ocupado = definirParticipantes.isPending || sortear.isPending

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><Users className="size-4 text-amber-400" aria-hidden />Quem está presente?</h2>
        {rodada.situacao === 'Sorteada' && (
          <p className="w-full rounded-lg border border-amber-900 bg-amber-950/40 p-2 text-xs text-amber-200">
            Salvar alterações desfaz o sorteio atual — será preciso sortear de novo.
          </p>
        )}
        {rodada.retroativa && (
          <p className="w-full rounded-lg border border-sky-900 bg-sky-950/40 p-2 text-xs text-sky-200">
            Rodada retroativa (data passada): marque quem jogou, monte as mesas como foram jogadas e lance os resultados — sem timer.
          </p>
        )}
        {rodada.situacao === 'Rascunho' && rodada.numeroNaEtapa > 1 && (
          <p className="w-full rounded-lg border border-sky-900 bg-sky-950/40 p-2 text-xs text-sky-200">
            Presentes e decks copiados da rodada anterior desta etapa. Desmarque quem foi embora — os resultados
            dele nas rodadas anteriores continuam valendo para a etapa. O sorteio evita repetir adversários e cadeiras.
          </p>
        )}
      </div>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
        <input type="search" placeholder="Filtrar jogadores" value={filtro} onChange={(e) => definirFiltro(e.target.value)} className="w-full pl-9" />
      </div>

      {lista.length === 0 && <Vazio>Nenhum jogador encontrado. <Link className="text-amber-300 hover:underline" to="/admin/jogadores">Cadastrar jogadores</Link></Vazio>}

      <ul className="space-y-1.5 pb-28">
        {lista.map((j) => {
          const decksDoJogador = decksPorJogador.get(j.id) ?? []
          const idDeck = presentes.get(j.id)
          const deck = decksDoJogador.find((d) => d.id === idDeck)
          const presente = presentes.has(j.id)
          return (
            <li key={j.id} className={`rounded-xl border p-2.5 transition ${presente ? 'border-amber-700/60 bg-amber-950/20' : 'border-zinc-800 bg-zinc-900/40'}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={presente} disabled={decksDoJogador.length === 0} onChange={() => marcarOuDesmarcar(j.id)} />
                  <span className="min-w-0 truncate font-medium">{nomeComApelido(j.nome, j.apelido)}</span>
                </label>
                {decksDoJogador.length === 0 ? (
                  <Link to="/admin/jogadores" className="text-xs text-zinc-500 hover:text-amber-300">sem deck — cadastrar</Link>
                ) : presente && (
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <select value={idDeck} onChange={(e) => escolherDeck(j.id, Number(e.target.value))} className="min-w-0 flex-1 sm:w-72" aria-label={`Deck de ${j.nome}`}>
                      {decksDoJogador.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nome} — {d.comandantes.map((c) => c.nome).join(' + ')}{d.situacao !== 'Aprovado' ? ` (${rotuloSituacaoDeck[d.situacao]})` : ''}
                        </option>
                      ))}
                    </select>
                    {deck && deck.situacao !== 'Aprovado' && <SeloSituacaoDeck situacao={deck.situacao} />}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {/* barra de ações fixa no rodapé */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-zinc-800 bg-zinc-950/95 px-4 py-3 backdrop-blur" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
          <div className="mr-auto text-sm">
            <b className="text-zinc-100">{quantidade}</b> presente{quantidade === 1 ? '' : 's'}
            {quantidade >= 4
              ? <span className="text-zinc-400"> · {mesas} mesa{mesas > 1 ? 's' : ''}{byes ? ` · ${byes} bye${byes > 1 ? 's' : ''}` : ''}</span>
              : <span className="text-amber-300"> · mínimo de 4 para sortear</span>}
            <ErroEmLinha erro={definirParticipantes.error ?? sortear.error} />
          </div>
          {aoCancelar && <button className="botao-discreto" onClick={aoCancelar} disabled={ocupado}>Cancelar</button>}
          <button className="botao-secundario" onClick={() => salvar('nada')} disabled={ocupado}>Salvar</button>
          <button className={rodada.retroativa ? 'botao-primario' : 'botao-secundario'} onClick={() => salvar('montar')} disabled={ocupado || quantidade < 2}>
            <LayoutGrid className="size-4" aria-hidden /> Montar mesas à mão
          </button>
          <button className={rodada.retroativa ? 'botao-secundario' : 'botao-primario'} onClick={() => salvar('sortear')} disabled={ocupado || quantidade < 4}>
            <Shuffle className="size-4" aria-hidden /> {ocupado ? 'Salvando…' : 'Salvar e sortear'}
          </button>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Passo 2: sorteio

function PassoSorteio({ rodada, aoEditarPresentes, aoMontarAMao }: { rodada: Rodada; aoEditarPresentes: () => void; aoMontarAMao: () => void }) {
  const sortear = useSortearRodada()
  const iniciar = useIniciarRodada()
  const [minutos, definirMinutos] = useState(rodada.duracaoMinutos)
  const mesaUnica = rodada.formatoFinalEtapa === 'MesaUnica'
  const decksNaoAprovados = rodada.participacoes.filter((p) => !p.bye && p.situacaoDeck !== 'Aprovado')

  async function sortearDeNovo() {
    if (confirm('Sortear as mesas novamente? O sorteio atual será substituído.')) await sortear.mutateAsync(rodada.id)
  }

  return (
    <section className="space-y-5">
      <div className="cartao flex flex-wrap items-end gap-3 p-4">
        {mesaUnica ? (
          <span className="text-sm text-zinc-300">Mesa final sem limite de tempo. Cadeiras sorteadas: a 1 começa.</span>
        ) : (
          <label className="block">
            <span className="rotulo">Duração (min)</span>
            <input type="number" min={1} max={600} value={minutos} onChange={(e) => definirMinutos(Number(e.target.value))} className="w-28" />
          </label>
        )}
        <button className="botao-primario" disabled={iniciar.isPending || minutos < 1}
          onClick={() => iniciar.mutate({ idRodada: rodada.id, duracaoMinutos: minutos })}>
          <Play className="size-4" aria-hidden /> {mesaUnica ? 'Iniciar mesa final' : 'Iniciar rodada'}
        </button>
        <div className="ml-auto flex flex-wrap gap-2">
          <button className="botao-secundario" onClick={sortearDeNovo} disabled={sortear.isPending}>
            <Shuffle className="size-4" aria-hidden /> Sortear novamente
          </button>
          <button className="botao-secundario" onClick={aoMontarAMao}>
            <LayoutGrid className="size-4" aria-hidden /> Montar à mão
          </button>
          <button className="botao-secundario" onClick={aoEditarPresentes}>
            <Pencil className="size-4" aria-hidden /> Editar presentes
          </button>
        </div>
        <div className="w-full"><ErroEmLinha erro={iniciar.error ?? sortear.error} /></div>
      </div>

      {decksNaoAprovados.length > 0 && (
        <AvisoDecks nomes={decksNaoAprovados.map((p) => `${p.nomeJogador} (${rotuloSituacaoDeck[p.situacaoDeck].toLowerCase()})`)} />
      )}

      {rodada.numeroNaEtapa > 1 && (
        <p className="text-xs text-zinc-400">
          Sorteio montado para evitar adversários e cadeiras das rodadas anteriores desta etapa (quando o número de jogadores permite).
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rodada.mesas.map((mesa) => (
          <section key={mesa.id} className="cartao p-3" aria-label={`Mesa ${mesa.numero}`}>
            <DesenhoMesa mesa={mesa} />
            <SeletorQuemComeca mesa={mesa} />
          </section>
        ))}
      </div>
      <ListaByes rodada={rodada} />
    </section>
  )
}

function AvisoDecks({ nomes }: { nomes: string[] }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-900 bg-amber-950/30 p-3 text-sm text-amber-200">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>Deck não aprovado: {nomes.join(', ')}. Não bloqueia a rodada.</span>
    </div>
  )
}

// ---------------------------------------------------------------- Passos 3/4: jogo, resultados, encerrar

function PassoJogo({ rodada, aoEditarPresentes, aoMontarAMao }: {
  rodada: Rodada
  /** só na rodada retroativa ainda não encerrada (o jogo pula o timer) */
  aoEditarPresentes?: () => void
  aoMontarAMao?: () => void
}) {
  const encerrar = useEncerrarRodada()
  const pendentes = rodada.mesas.filter((m) => m.resultado === 'Pendente')
  const encerrada = rodada.situacao === 'Encerrada'
  const mesaUnica = rodada.formatoFinalEtapa === 'MesaUnica'

  async function confirmarEncerramento() {
    const pergunta = mesaUnica
      ? 'Encerrar a mesa final? As colocações definem as primeiras posições do ranking da temporada.'
      : `Encerrar a rodada ${rodada.numeroNaEtapa} da etapa ${rodada.numeroEtapa}? Os pontos entram no ranking.`
    if (confirm(pergunta)) await encerrar.mutateAsync(rodada.id)
  }

  return (
    <section className="space-y-5">
      {!encerrada && rodada.cronometro && !mesaUnica && (
        <Cronometro cronometro={rodada.cronometro} agoraServidor={rodada.agoraServidor} turnosExtras={rodada.turnosExtrasAposTempo} />
      )}

      {encerrada && <SugestaoNovaRodada rodada={rodada} />}

      {rodada.situacao === 'Sorteada' && (
        <div className="cartao flex flex-wrap items-center gap-2 p-3 text-sm text-sky-200">
          <span className="mr-auto">Rodada retroativa: lance o resultado de cada mesa e encerre. Não precisa iniciar o timer.</span>
          {aoMontarAMao && <button className="botao-secundario botao-pequeno" onClick={aoMontarAMao}><LayoutGrid className="size-4" aria-hidden />Mudar mesas</button>}
          {aoEditarPresentes && <button className="botao-secundario botao-pequeno" onClick={aoEditarPresentes}><Pencil className="size-4" aria-hidden />Editar presentes</button>}
        </div>
      )}

      {encerrada ? (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-sm text-zinc-300">
          Rodada encerrada em {formatarDataHora(rodada.encerradaEm)}. Resultados ainda podem ser corrigidos — o ranking é recalculado.
        </p>
      ) : (
        <p className="text-sm text-zinc-400">
          {mesaUnica
            ? 'Toque nos jogadores na ordem em que saíram da mesa: o primeiro toque é o 1º, o segundo é o 2º… O último é preenchido sozinho.'
            : 'Toque no jogador vencedor de cada mesa e confirme, ou marque empate.'}
        </p>
      )}

      <div className={mesaUnica ? 'max-w-xl' : 'grid gap-4 md:grid-cols-2 xl:grid-cols-3'}>
        {rodada.mesas.map((mesa) => mesaUnica
          ? <CartaoOrdemSaida key={mesa.id} rodada={rodada} mesa={mesa} />
          : <CartaoResultadoMesa key={mesa.id} rodada={rodada} mesa={mesa} />)}
      </div>
      <ListaByes rodada={rodada} />

      {!encerrada && (
        <div className="cartao flex flex-wrap items-center gap-3 p-4">
          <span className="mr-auto text-sm text-zinc-300">
            {pendentes.length === 0 ? 'Todas as mesas têm resultado.' : `Faltam ${pendentes.length} mesa${pendentes.length > 1 ? 's' : ''}: ${pendentes.map((m) => m.numero).join(', ')}.`}
          </span>
          <button className="botao-primario" onClick={confirmarEncerramento} disabled={pendentes.length > 0 || encerrar.isPending}>
            <Flag className="size-4" aria-hidden /> Encerrar rodada
          </button>
          <div className="w-full"><ErroEmLinha erro={encerrar.error} /></div>
        </div>
      )}
    </section>
  )
}

function CartaoResultadoMesa({ rodada, mesa }: { rodada: Rodada; mesa: Mesa }) {
  const registrar = useRegistrarResultadoMesa()
  const encerrada = rodada.situacao === 'Encerrada'
  const [editando, definirEditando] = useState(mesa.resultado === 'Pendente' && !encerrada)
  // Jogadores marcados: 1 = vencedor; 2 ou mais = empate só entre eles (os outros perdem).
  const [marcados, definirMarcados] = useState<number[]>([])
  const nomeDe = (id: number) => mesa.cadeiras.find((c) => c.participacao.id === id)?.participacao.nomeJogador ?? ''
  const todos = marcados.length === mesa.cadeiras.length

  function alternar(idParticipacao: number) {
    definirMarcados(marcados.includes(idParticipacao) ? marcados.filter((id) => id !== idParticipacao) : [...marcados, idParticipacao])
  }

  /** "vitoria" = o único marcado; "empate-marcados" = empate entre os marcados; "empate-todos" = empate geral. */
  async function enviar(tipo: 'vitoria' | 'empate-marcados' | 'empate-todos') {
    if (encerrada && !confirm('Corrigir o resultado de uma rodada encerrada? O ranking será recalculado.')) return
    await registrar.mutateAsync(tipo === 'vitoria'
      ? { idMesa: mesa.id, resultado: 'Vitoria', idParticipacaoVencedora: marcados[0] }
      : { idMesa: mesa.id, resultado: 'Empate', idParticipacaoVencedora: null, idsParticipacoesEmpatadas: tipo === 'empate-marcados' ? marcados : [] })
    definirMarcados([])
    definirEditando(false)
  }

  const empatadosGravados = mesa.cadeiras.filter((c) => c.empatou)
  const textoResultado = mesa.resultado === 'Vitoria'
    ? <>Vitória: <b>{nomeDe(mesa.idParticipacaoVencedora ?? 0)}</b></>
    : mesa.resultado === 'Empate'
      ? empatadosGravados.length < mesa.cadeiras.length
        ? <>Empate entre <b>{empatadosGravados.map((c) => c.participacao.nomeJogador).join(', ')}</b></>
        : 'Empate entre todos'
      : 'Sem resultado'

  return (
    <section className={`cartao p-3 ${editando ? 'ring-1 ring-amber-700/60' : ''}`} aria-label={`Mesa ${mesa.numero}`}>
      <DesenhoMesa
        mesa={mesa}
        aoClicarCadeira={editando ? (c) => alternar(c.participacao.id) : undefined}
        idsEscolhidos={editando ? marcados : undefined}
      />
      {editando && (
        <p className="mt-2 text-xs text-zinc-400">
          Toque no vencedor. Empate só entre alguns (ex.: os 2 que sobraram vivos)? Marque esses jogadores. "Empate" sem marcar ninguém = empate entre todos.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {editando ? (
          <>
            {marcados.length <= 1 ? (
              <button className="botao-primario botao-pequeno flex-1" disabled={marcados.length !== 1 || registrar.isPending} onClick={() => enviar('vitoria')}>
                <Check className="size-4" aria-hidden /> {marcados.length === 1 ? `Vitória: ${nomeDe(marcados[0])}` : 'Selecione o vencedor'}
              </button>
            ) : (
              <button className="botao-primario botao-pequeno flex-1" disabled={registrar.isPending} onClick={() => enviar(todos ? 'empate-todos' : 'empate-marcados')}>
                <Handshake className="size-4" aria-hidden /> {todos ? 'Empate entre todos' : `Empate entre ${marcados.length}: ${marcados.map(nomeDe).join(', ')}`}
              </button>
            )}
            {marcados.length === 0 && (
              <button className="botao-secundario botao-pequeno" disabled={registrar.isPending} onClick={() => enviar('empate-todos')}>
                <Handshake className="size-4" aria-hidden /> Empate
              </button>
            )}
            {marcados.length > 0 && (
              <button className="botao-discreto botao-pequeno" onClick={() => definirMarcados([])}>Limpar</button>
            )}
            {mesa.resultado !== 'Pendente' && (
              <button className="botao-discreto botao-pequeno" onClick={() => { definirEditando(false); definirMarcados([]) }}>Cancelar</button>
            )}
          </>
        ) : (
          <>
            <span className="mr-auto text-sm text-zinc-300">{textoResultado}</span>
            {(!encerrada || rodada.temporadaAtiva) && (
              <button className="botao-discreto botao-pequeno" onClick={() => definirEditando(true)}>
                <Pencil className="size-3.5" aria-hidden /> {encerrada ? 'Corrigir' : 'Alterar'}
              </button>
            )}
          </>
        )}
      </div>
      {!encerrada && <SeletorQuemComeca mesa={mesa} />}
      {rodada.temporadaAtiva && <CorrecaoDecks rodada={rodada} mesa={mesa} />}
      {mesa.alteradaPor && !editando && (
        <p className="mt-1 text-[0.7rem] text-zinc-500">Registrado por {mesa.alteradaPor} em {formatarDataHora(mesa.alteradaEm)}</p>
      )}
      <ErroEmLinha erro={registrar.error} />
    </section>
  )
}

/**
 * Mesa final única: o lojista toca nos jogadores na ordem em que saíram da mesa (1º, 2º, 3º…). Tocar de novo tira o
 * jogador da ordem. Quando falta um só, ele fica com a última posição ao confirmar.
 */
function CartaoOrdemSaida({ rodada, mesa }: { rodada: Rodada; mesa: Mesa }) {
  const registrar = useRegistrarColocacoesMesa()
  const encerrada = rodada.situacao === 'Encerrada'
  const [editando, definirEditando] = useState(mesa.resultado === 'Pendente' && !encerrada)
  const [ordem, definirOrdem] = useState<number[]>([])
  const total = mesa.cadeiras.length
  const nomeDe = (id: number) => mesa.cadeiras.find((c) => c.participacao.id === id)?.participacao.nomeJogador ?? ''
  const restantes = mesa.cadeiras.map((c) => c.participacao.id).filter((id) => !ordem.includes(id))
  const completa = restantes.length <= 1 ? [...ordem, ...restantes] : null

  function alternar(idParticipacao: number) {
    definirOrdem(ordem.includes(idParticipacao) ? ordem.filter((id) => id !== idParticipacao) : [...ordem, idParticipacao])
  }

  async function enviar() {
    if (!completa) return
    if (encerrada && !confirm('Corrigir o resultado da mesa final? O ranking será recalculado.')) return
    await registrar.mutateAsync({ idMesa: mesa.id, idsParticipacoes: completa })
    definirOrdem([])
    definirEditando(false)
  }

  const gravada = [...mesa.cadeiras].filter((c) => c.colocacao != null).sort((a, b) => a.colocacao! - b.colocacao!)

  return (
    <section className={`cartao p-3 ${editando ? 'ring-1 ring-amber-700/60' : ''}`} aria-label="Mesa final">
      <DesenhoMesa
        mesa={mesa}
        aoClicarCadeira={editando ? (c) => alternar(c.participacao.id) : undefined}
        colocacoes={editando ? new Map(ordem.map((id, indice) => [id, indice + 1])) : undefined}
      />
      {editando ? (
        <div className="mt-3 space-y-2">
          <ol className="space-y-1 text-sm">
            {Array.from({ length: total }, (_, indice) => {
              const id = ordem[indice] ?? (indice === total - 1 && restantes.length === 1 ? restantes[0] : undefined)
              return (
                <li key={indice} className="flex items-center gap-2">
                  <span className="w-7 font-display font-bold text-amber-400">{indice + 1}º</span>
                  <span className={id ? 'text-zinc-100' : 'text-zinc-500'}>
                    {id ? nomeDe(id) : indice === ordem.length ? 'toque no próximo a sair…' : '—'}
                    {id && indice >= ordem.length && <span className="ml-1 text-xs text-zinc-500">(último que sobrou)</span>}
                  </span>
                </li>
              )
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <button className="botao-primario botao-pequeno flex-1" disabled={!completa || registrar.isPending} onClick={enviar}>
              <Check className="size-4" aria-hidden /> {completa ? 'Confirmar colocações' : `Faltam ${restantes.length - 1}`}
            </button>
            {ordem.length > 0 && (
              <button className="botao-discreto botao-pequeno" onClick={() => definirOrdem(ordem.slice(0, -1))}>
                <Undo2 className="size-4" aria-hidden /> Desfazer
              </button>
            )}
            {mesa.resultado !== 'Pendente' && (
              <button className="botao-discreto botao-pequeno" onClick={() => { definirEditando(false); definirOrdem([]) }}>Cancelar</button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-start gap-2">
          {gravada.length > 0 ? (
            <ol className="mr-auto space-y-0.5 text-sm text-zinc-300">
              {gravada.map((c) => (
                <li key={c.participacao.id}><b className="text-amber-400">{c.colocacao}º</b> {c.participacao.nomeJogador}</li>
              ))}
            </ol>
          ) : <span className="mr-auto text-sm text-zinc-300">Sem resultado</span>}
          {(!encerrada || rodada.temporadaAtiva) && (
            <button className="botao-discreto botao-pequeno" onClick={() => definirEditando(true)}>
              <Pencil className="size-3.5" aria-hidden /> {encerrada ? 'Corrigir' : 'Alterar'}
            </button>
          )}
        </div>
      )}
      {!encerrada && <SeletorQuemComeca mesa={mesa} />}
      {rodada.temporadaAtiva && <CorrecaoDecks rodada={rodada} mesa={mesa} />}
      {mesa.alteradaPor && !editando && (
        <p className="mt-1 text-[0.7rem] text-zinc-500">Registrado por {mesa.alteradaPor} em {formatarDataHora(mesa.alteradaEm)}</p>
      )}
      <ErroEmLinha erro={registrar.error} />
    </section>
  )
}

/**
 * Depois de encerrar: sugere registrar a próxima rodada na mesma etapa (já com os mesmos presentes, que o lojista
 * ajusta). Na mesa final, para quando completa as rodadas previstas.
 */
function SugestaoNovaRodada({ rodada }: { rodada: Rodada }) {
  const criar = useCriarRodada()
  const rodadas = useRodadasTemporada(rodada.idTemporada)
  const navegar = useNavigate()
  if (!rodadas.data) return null

  // Já existe rodada depois desta na etapa? Então não sugere de novo.
  const temSeguinte = rodadas.data.some((r) => r.idEtapa === rodada.idEtapa && r.numeroNaEtapa > rodada.numeroNaEtapa)
  if (temSeguinte) return null

  const finalCompleta = rodada.etapaFinal && rodada.rodadasPrevistasEtapa != null && rodada.numeroNaEtapa >= rodada.rodadasPrevistasEtapa
  if (finalCompleta) {
    return (
      <div className="cartao flex flex-wrap items-center gap-3 border-amber-700 p-4">
        <Trophy className="size-6 text-amber-400" aria-hidden />
        <span className="mr-auto text-sm text-zinc-200">
          {rodada.formatoFinalEtapa === 'MesaUnica'
            ? 'Mesa final concluída! As colocações já definem o topo do ranking da temporada.'
            : 'Mesa final concluída! Os pontos da colocação já entraram no ranking.'}
        </span>
        <Link className="botao-primario" to={`/temporadas/${rodada.idTemporada}`}>Ver ranking</Link>
      </div>
    )
  }

  async function registrar() {
    const nova = await criar.mutateAsync({ idTemporada: rodada.idTemporada, data: null, duracaoMinutos: rodada.duracaoMinutos, idEtapa: rodada.idEtapa })
    navegar(`/admin/rodadas/${nova.id}`)
  }

  const proxima = rodada.numeroNaEtapa + 1
  return (
    <div className="cartao flex flex-wrap items-center gap-3 border-amber-700/70 p-4">
      <span className="mr-auto text-sm text-zinc-200">
        {rodada.etapaFinal
          ? `Próxima: rodada ${proxima} de ${rodada.rodadasPrevistasEtapa} da mesa final, com os mesmos finalistas.`
          : `Vai ter mais uma rodada nesta etapa? Os presentes desta rodada já vêm marcados — é só desmarcar quem foi embora.`}
      </span>
      <button className="botao-primario" onClick={registrar} disabled={criar.isPending}>
        <Plus className="size-4" aria-hidden /> Registrar rodada {proxima}
      </button>
      <div className="w-full"><ErroEmLinha erro={criar.error} /></div>
    </div>
  )
}

/**
 * Corrige o deck de quem jogou a mesa (ex.: o lojista marcou o deck errado). Funciona também com a rodada encerrada,
 * enquanto a temporada estiver aberta; o ranking de comandantes é recalculado.
 */
function CorrecaoDecks({ rodada, mesa }: { rodada: Rodada; mesa: Mesa }) {
  const decks = useDecks()
  const trocar = useTrocarDeck()
  const encerrada = rodada.situacao === 'Encerrada'

  async function escolher(idParticipacao: number, idDeck: number, nomeJogador: string) {
    if (encerrada && !confirm(`Trocar o deck de ${nomeJogador} nesta rodada encerrada?`)) return
    await trocar.mutateAsync({ idParticipacao, idDeck })
  }

  return (
    <details className="mt-2 text-xs text-zinc-400">
      <summary className="cursor-pointer select-none hover:text-zinc-200">Corrigir decks desta mesa</summary>
      <ul className="mt-2 space-y-1.5">
        {[...mesa.cadeiras].sort((a, b) => a.numero - b.numero).map(({ participacao: p }) => {
          const doJogador = (decks.data ?? []).filter((d) => d.idJogador === p.idJogador)
          return (
            <li key={p.id} className="grid grid-cols-[minmax(0,7rem)_1fr] items-center gap-2">
              <span className="truncate text-zinc-300">{p.nomeJogador}</span>
              <select className="min-w-0 py-1 text-sm" value={p.idDeck} disabled={trocar.isPending || doJogador.length < 2}
                aria-label={`Deck de ${p.nomeJogador}`} onChange={(e) => escolher(p.id, Number(e.target.value), p.nomeJogador)}>
                {doJogador.length === 0 && <option value={p.idDeck}>{p.nomeDeck}</option>}
                {doJogador.map((d) => <option key={d.id} value={d.id}>{d.nome} — {d.comandantes.map((c) => c.nome).join(' + ')}</option>)}
              </select>
            </li>
          )
        })}
      </ul>
      <ErroEmLinha erro={trocar.error} />
    </details>
  )
}
