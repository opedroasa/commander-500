// Consultas e alterações na API usando o TanStack Query (cache, recarregar, carregando/erro).
// Os nomes começam com "use" porque é a regra do React para hooks.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requisitar } from './cliente'
import type {
  Administrador, CartaScryfall, ConfiguracaoLoja, ConfiguracaoTemporada, Deck, DeckEnvio, DetalheEtapa, EstatisticaComandante, Etapa, FinalistaSugerido, FormatoFinal, Foto, Jogador,
  JogadorEnvio, JogadorLista, LinhaRanking, PaginaComandante, PaginaJogador, PerfilJogador, Regulamento, ResultadoMesa, Rodada, SituacaoDeck, Temporada, TemporadaEnvio, TemporadaHallDaFama,
} from './tipos'

/** Chaves do cache. Alterar algo "invalida" as chaves relacionadas para a tela buscar de novo. */
export const chaves = {
  temporadas: ['temporadas'] as const,
  temporada: (id: number) => ['temporadas', id] as const,
  ranking: (id: number) => ['temporadas', id, 'ranking'] as const,
  rodadasTemporada: (id: number) => ['temporadas', id, 'rodadas'] as const,
  etapasTemporada: (id: number) => ['temporadas', id, 'etapas'] as const,
  rodada: (id: number) => ['rodadas', id] as const,
  rodadasAtuais: ['rodadas', 'atuais'] as const,
  etapa: (id: number) => ['etapas', id] as const,
  jogadores: ['jogadores'] as const,
  decks: ['decks'] as const,
  estatisticasComandantes: (idTemporada: number | null) => ['estatisticas-comandantes', idTemporada ?? 'todas'] as const,
  perfil: (id: number, idTemporada: number | null) => ['perfil', id, idTemporada ?? 'todas'] as const,
  regulamento: ['regulamento'] as const,
  configuracaoLoja: ['configuracao-loja'] as const,
  hallDaFama: ['hall-da-fama'] as const,
  jogadoresPublicos: ['estatisticas', 'jogadores'] as const,
  paginaJogador: (id: number) => ['estatisticas', 'jogadores', id] as const,
  paginaComandante: (chave: string) => ['estatisticas', 'comandantes', chave] as const,
  administradores: ['administradores'] as const,
  finalistas: (id: number, quantidade: number) => ['temporadas', id, 'finalistas', quantidade] as const,
}

// ---------- Consultas públicas
export const useTemporadas = () => useQuery({ queryKey: chaves.temporadas, queryFn: () => requisitar<Temporada[]>('/api/temporadas') })
export const useTemporada = (id: number) =>
  useQuery({ queryKey: chaves.temporada(id), queryFn: () => requisitar<Temporada>(`/api/temporadas/${id}`) })
export const useRanking = (id: number) =>
  useQuery({ queryKey: chaves.ranking(id), queryFn: () => requisitar<LinhaRanking[]>(`/api/temporadas/${id}/ranking`) })
/** Ranking de comandantes de uma temporada, ou de todas quando nulo (aí lista também quem só tem deck). */
export const useEstatisticasComandantes = (idTemporada: number | null) =>
  useQuery({
    queryKey: chaves.estatisticasComandantes(idTemporada),
    queryFn: () => requisitar<EstatisticaComandante[]>(
      idTemporada ? `/api/temporadas/${idTemporada}/comandantes` : '/api/comandantes/estatisticas'),
  })
export const useEtapasTemporada = (id: number) =>
  useQuery({ queryKey: chaves.etapasTemporada(id), queryFn: () => requisitar<Etapa[]>(`/api/temporadas/${id}/etapas`) })
export const useEtapa = (id: number, habilitada = true) =>
  useQuery({ queryKey: chaves.etapa(id), queryFn: () => requisitar<DetalheEtapa>(`/api/etapas/${id}`), enabled: habilitada })
export const usePerfilJogador = (id: number | null, idTemporada: number | null) =>
  useQuery({
    queryKey: chaves.perfil(id ?? 0, idTemporada),
    queryFn: () => requisitar<PerfilJogador>(`/api/jogadores/${id}/perfil${idTemporada ? `?idTemporada=${idTemporada}` : ''}`),
    enabled: id != null,
  })
export const useConfiguracaoLoja = () =>
  useQuery({ queryKey: chaves.configuracaoLoja, queryFn: () => requisitar<ConfiguracaoLoja>('/api/configuracoes-loja'), staleTime: 5 * 60_000 })
export const useHallDaFama = () =>
  useQuery({ queryKey: chaves.hallDaFama, queryFn: () => requisitar<TemporadaHallDaFama[]>('/api/hall-da-fama') })
export const useJogadoresPublicos = () =>
  useQuery({ queryKey: chaves.jogadoresPublicos, queryFn: () => requisitar<JogadorLista[]>('/api/estatisticas/jogadores') })
export const usePaginaJogador = (id: number) =>
  useQuery({ queryKey: chaves.paginaJogador(id), queryFn: () => requisitar<PaginaJogador>(`/api/estatisticas/jogadores/${id}`) })
export const usePaginaComandante = (chave: string) =>
  useQuery({ queryKey: chaves.paginaComandante(chave), queryFn: () => requisitar<PaginaComandante>(`/api/estatisticas/comandantes/${encodeURIComponent(chave)}`) })
export const useRegulamento = () =>
  useQuery({ queryKey: chaves.regulamento, queryFn: () => requisitar<Regulamento>('/api/regulamento') })
export const useRodadasTemporada = (id: number) =>
  useQuery({ queryKey: chaves.rodadasTemporada(id), queryFn: () => requisitar<Rodada[]>(`/api/temporadas/${id}/rodadas`) })

// Atualização automática (polling). Cada consulta mantém a Api ligada, então só consultamos rápido quando há algo
// acontecendo. Com a aba escondida (celular bloqueado, outra aba na frente) o TanStack Query já para de consultar.
/** Com rodada sorteada ou em andamento: de quanto em quanto tempo buscar mesas e resultados. */
export const INTERVALO_AO_VIVO_MS = 20_000
/** Sem nenhuma rodada acontecendo: só confere de vez em quando se começou uma. */
export const INTERVALO_SEM_RODADA_MS = 5 * 60_000

const estaAcontecendo = (rodada: Rodada) => rodada.situacao === 'Sorteada' || rodada.situacao === 'EmAndamento'

/** Dados ao vivo de uma rodada: atualiza enquanto ela está sorteada ou em andamento e para quando termina. */
export const useRodada = (id: number, intervaloMs = 0) =>
  useQuery({
    queryKey: chaves.rodada(id),
    queryFn: () => requisitar<Rodada>(`/api/rodadas/${id}`),
    refetchInterval: (consulta) => {
      const rodada = consulta.state.data
      if (!intervaloMs || rodada?.situacao === 'Encerrada') return false
      return rodada && !estaAcontecendo(rodada) ? INTERVALO_SEM_RODADA_MS : intervaloMs
    },
  })

/** Rodadas sorteadas/em andamento de todas as temporadas: rápido quando há alguma, devagar quando não há. */
export const useRodadasAtuais = (intervaloMs = INTERVALO_AO_VIVO_MS) =>
  useQuery({
    queryKey: chaves.rodadasAtuais,
    queryFn: () => requisitar<Rodada[]>('/api/rodadas/atuais'),
    refetchInterval: (consulta) => ((consulta.state.data ?? []).some(estaAcontecendo) ? intervaloMs : INTERVALO_SEM_RODADA_MS),
  })

// ---------- Consultas do admin
export const useJogadores = () => useQuery({ queryKey: chaves.jogadores, queryFn: () => requisitar<Jogador[]>('/api/jogadores') })
export const useAdministradores = () =>
  useQuery({ queryKey: chaves.administradores, queryFn: () => requisitar<Administrador[]>('/api/administradores') })
export const useDecks = () => useQuery({ queryKey: chaves.decks, queryFn: () => requisitar<Deck[]>('/api/decks') })
/** Busca de comandante no Scryfall (admin), a partir de 2 letras. */
export const useBuscaScryfall = (texto: string) =>
  useQuery({
    queryKey: ['scryfall', texto.trim().toLowerCase()],
    queryFn: () => requisitar<CartaScryfall[]>(`/api/scryfall/comandantes?busca=${encodeURIComponent(texto.trim())}`),
    enabled: texto.trim().length >= 2,
    staleTime: 60 * 60_000,
    retry: false,
  })

/** Top N do ranking com o último deck de cada um (sugestão para a mesa final). */
export const useFinalistasSugeridos = (idTemporada: number, quantidade: number, habilitada: boolean) =>
  useQuery({
    queryKey: chaves.finalistas(idTemporada, quantidade),
    queryFn: () => requisitar<FinalistaSugerido[]>(`/api/temporadas/${idTemporada}/finalistas?quantidade=${quantidade}`),
    enabled: habilitada,
  })

// ---------- Alterações
/** Alteração genérica que, ao dar certo, invalida as chaves informadas. */
function useAlteracao<TDados, TResultado = unknown>(funcao: (dados: TDados) => Promise<TResultado>, invalidar: readonly (readonly unknown[])[]) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: funcao,
    onSuccess: async () => {
      await Promise.all(invalidar.map((chave) => cache.invalidateQueries({ queryKey: chave })))
    },
  })
}

// Administradores
export const useCriarAdministrador = () =>
  useAlteracao((dados: { email: string; senha: string }) =>
    requisitar<Administrador>('/api/administradores', { metodo: 'POST', corpo: dados }), [chaves.administradores])
export const useAlterarSenhaAdministrador = () =>
  useAlteracao(({ id, senha }: { id: number; senha: string }) =>
    requisitar<void>(`/api/administradores/${id}/senha`, { metodo: 'PUT', corpo: { senha } }), [chaves.administradores])
export const useExcluirAdministrador = () =>
  useAlteracao((id: number) => requisitar<void>(`/api/administradores/${id}`, { metodo: 'DELETE' }), [chaves.administradores])

// Jogadores
export const useSalvarJogador = () =>
  useAlteracao(({ id, dados }: { id?: number; dados: JogadorEnvio }) =>
    id ? requisitar<Jogador>(`/api/jogadores/${id}`, { metodo: 'PUT', corpo: dados })
       : requisitar<Jogador>('/api/jogadores', { metodo: 'POST', corpo: dados }),
  [chaves.jogadores, chaves.decks, ['perfil'], ['estatisticas']])
export const useExcluirJogador = () =>
  useAlteracao((id: number) => requisitar<void>(`/api/jogadores/${id}`, { metodo: 'DELETE' }), [chaves.jogadores, chaves.decks, ['perfil'], ['estatisticas']])

// Decks
export const useSalvarDeck = () =>
  useAlteracao(({ id, dados }: { id?: number; dados: DeckEnvio }) =>
    id ? requisitar<Deck>(`/api/decks/${id}`, { metodo: 'PUT', corpo: dados })
       : requisitar<Deck>('/api/decks', { metodo: 'POST', corpo: dados }),
  [chaves.decks, chaves.jogadores, ['estatisticas-comandantes'], ['perfil'], ['estatisticas']])
export const useRevisarDeck = () =>
  useAlteracao(({ id, situacao, observacao }: { id: number; situacao: SituacaoDeck; observacao: string | null }) =>
    requisitar<Deck>(`/api/decks/${id}/revisao`, { metodo: 'PATCH', corpo: { situacao, observacao } }),
  [chaves.decks, ['rodadas'], ['perfil']])
export const useExcluirDeck = () =>
  useAlteracao((id: number) => requisitar<void>(`/api/decks/${id}`, { metodo: 'DELETE' }),
    [chaves.decks, chaves.jogadores, ['estatisticas-comandantes'], ['perfil'], ['estatisticas']])

// Temporadas
export const useSalvarTemporada = () =>
  useAlteracao(({ id, dados }: { id?: number; dados: TemporadaEnvio }) =>
    id ? requisitar<Temporada>(`/api/temporadas/${id}`, { metodo: 'PUT', corpo: dados })
       : requisitar<Temporada>('/api/temporadas', { metodo: 'POST', corpo: dados }),
  [chaves.temporadas])
export const useSalvarConfiguracaoTemporada = () =>
  useAlteracao(({ id, configuracao }: { id: number; configuracao: ConfiguracaoTemporada }) =>
    requisitar<Temporada>(`/api/temporadas/${id}/configuracao`, { metodo: 'PUT', corpo: configuracao }), [chaves.temporadas])
export const useDefinirProximaEtapa = () =>
  useAlteracao(({ id, proximaEtapaEm, prazoListas }: { id: number; proximaEtapaEm: string | null; prazoListas: string | null }) =>
    requisitar<Temporada>(`/api/temporadas/${id}/proxima-etapa`, { metodo: 'PUT', corpo: { proximaEtapaEm, prazoListas } }), [chaves.temporadas])
export const useSalvarConfiguracaoLoja = () =>
  useAlteracao((dados: ConfiguracaoLoja) => requisitar<ConfiguracaoLoja>('/api/configuracoes-loja', { metodo: 'PUT', corpo: dados }),
    [chaves.configuracaoLoja])

/** Foto do top da etapa ou da temporada. Sem arquivo, só troca a legenda. */
export const useEnviarFoto = () =>
  useAlteracao(({ tipo, id, arquivo, legenda }: { tipo: 'etapas' | 'temporadas'; id: number; arquivo: Blob | null; legenda: string }) => {
    const formulario = new FormData()
    if (arquivo) formulario.append('arquivo', arquivo, 'foto.jpg')
    formulario.append('legenda', legenda)
    return requisitar<Foto>(`/api/${tipo}/${id}/foto`, { metodo: 'POST', corpo: formulario })
  }, [chaves.temporadas, ['etapas'], chaves.hallDaFama])
export const useRemoverFoto = () =>
  useAlteracao(({ tipo, id }: { tipo: 'etapas' | 'temporadas'; id: number }) =>
    requisitar<void>(`/api/${tipo}/${id}/foto`, { metodo: 'DELETE' }), [chaves.temporadas, ['etapas'], chaves.hallDaFama])

export const useSalvarRegulamento = () =>
  useAlteracao((conteudo: string) => requisitar<Regulamento>('/api/regulamento', { metodo: 'PUT', corpo: { conteudo } }), [chaves.regulamento])
export const useEncerrarTemporada = () =>
  useAlteracao((id: number) => requisitar<Temporada>(`/api/temporadas/${id}/encerrar`, { metodo: 'POST' }), [chaves.temporadas])
export const useExcluirTemporada = () =>
  useAlteracao((id: number) => requisitar<void>(`/api/temporadas/${id}`, { metodo: 'DELETE' }), [chaves.temporadas])

// Rodadas — toda alteração invalida temporadas (ranking, histórico, contagens), rodadas, etapas, estatísticas e perfis.
const chavesRodada = [chaves.temporadas, ['rodadas'], ['etapas'], ['estatisticas-comandantes'], ['perfil'], ['estatisticas'], ['hall-da-fama']] as const
/** Nova rodada: pela data (cria a etapa se for um dia novo; data passada = retroativa) ou numa etapa existente (idEtapa). */
export const useCriarRodada = () =>
  useAlteracao(({ idTemporada, data, duracaoMinutos, idEtapa }: { idTemporada: number; data: string | null; duracaoMinutos: number | null; idEtapa?: number | null }) =>
    requisitar<Rodada>(`/api/temporadas/${idTemporada}/rodadas`, { metodo: 'POST', corpo: { data, duracaoMinutos, idEtapa: idEtapa ?? null } }), chavesRodada)
export const useCriarMesaFinal = () =>
  useAlteracao(({ idTemporada, ...corpo }: {
    idTemporada: number; data: string; formato: FormatoFinal; quantidadeRodadas: number; finalistas: { idJogador: number; idDeck: number }[]
  }) =>
    requisitar<Rodada>(`/api/temporadas/${idTemporada}/mesa-final`, { metodo: 'POST', corpo }), chavesRodada)
/** Mesas montadas à mão: cada mesa = ids de participação na ordem das cadeiras. Quem ficar de fora é bye. */
export const useMontarMesas = () =>
  useAlteracao(({ idRodada, mesas }: { idRodada: number; mesas: number[][] }) =>
    requisitar<Rodada>(`/api/rodadas/${idRodada}/mesas`, { metodo: 'PUT', corpo: { mesas } }), chavesRodada)
/** Corrige o deck de um jogador na rodada (também encerrada, com a temporada aberta). */
export const useTrocarDeck = () =>
  useAlteracao(({ idParticipacao, idDeck }: { idParticipacao: number; idDeck: number }) =>
    requisitar<Rodada>(`/api/participacoes/${idParticipacao}/deck`, { metodo: 'PUT', corpo: { idDeck } }), chavesRodada)
export const useDefinirQuemComeca = () =>
  useAlteracao(({ idMesa, idParticipacao }: { idMesa: number; idParticipacao: number }) =>
    requisitar<Rodada>(`/api/mesas/${idMesa}/quem-comeca`, { metodo: 'PUT', corpo: { idParticipacao } }), chavesRodada)
export const useDefinirParticipantes = () =>
  useAlteracao(({ idRodada, participantes }: { idRodada: number; participantes: { idJogador: number; idDeck: number }[] }) =>
    requisitar<Rodada>(`/api/rodadas/${idRodada}/participantes`, { metodo: 'PUT', corpo: participantes }), chavesRodada)
export const useSortearRodada = () =>
  useAlteracao((idRodada: number) => requisitar<Rodada>(`/api/rodadas/${idRodada}/sortear`, { metodo: 'POST' }), chavesRodada)
export const useIniciarRodada = () =>
  useAlteracao(({ idRodada, duracaoMinutos }: { idRodada: number; duracaoMinutos: number }) =>
    requisitar<Rodada>(`/api/rodadas/${idRodada}/iniciar`, { metodo: 'POST', corpo: { duracaoMinutos } }), chavesRodada)
/** Resultado da mesa. Empate com idsParticipacoesEmpatadas = empate parcial (só eles empatam; os outros perdem). */
export const useRegistrarResultadoMesa = () =>
  useAlteracao(({ idMesa, resultado, idParticipacaoVencedora, idsParticipacoesEmpatadas }: {
    idMesa: number; resultado: ResultadoMesa; idParticipacaoVencedora: number | null; idsParticipacoesEmpatadas?: number[]
  }) =>
    requisitar<Rodada>(`/api/mesas/${idMesa}/resultado`, { metodo: 'PUT', corpo: { resultado, idParticipacaoVencedora, idsParticipacoesEmpatadas: idsParticipacoesEmpatadas ?? null } }), chavesRodada)
/** Mesa final única: participações na ordem de saída (1º, 2º, 3º…). */
export const useRegistrarColocacoesMesa = () =>
  useAlteracao(({ idMesa, idsParticipacoes }: { idMesa: number; idsParticipacoes: number[] }) =>
    requisitar<Rodada>(`/api/mesas/${idMesa}/colocacoes`, { metodo: 'PUT', corpo: { idsParticipacoes } }), chavesRodada)
export const useEncerrarRodada = () =>
  useAlteracao((idRodada: number) => requisitar<Rodada>(`/api/rodadas/${idRodada}/encerrar`, { metodo: 'POST' }), chavesRodada)
export const useExcluirRodada = () =>
  useAlteracao((idRodada: number) => requisitar<void>(`/api/rodadas/${idRodada}`, { metodo: 'DELETE' }), chavesRodada)
