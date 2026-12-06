// Cliente HTTP: todas as chamadas para a API passam por aqui.
// - manda o token de login (Authorization: Bearer) quando o admin está logado
// - transforma o erro da API (ProblemDetails com "detail") em ErroApi com a mensagem em português

/** Endereço da API. Vazio em desenvolvimento (o Vite repassa /api). Em produção (Cloudflare Pages) é o endereço da Api no Render, em VITE_API_URL. */
const ENDERECO_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const enderecoApi = (caminho: string) => `${ENDERECO_BASE}${caminho}`

// ---------- Servidor acordando
// A Api no plano grátis do Render desliga depois de um tempo sem acessos e leva cerca de 1 minuto para ligar de novo.
// Enquanto isso, o site mostra a tela de espera (componentes/AvisoServidor.tsx) com um cronômetro.

/** Quanto uma resposta pode demorar antes de mostrar a tela de espera. */
const ESPERA_ANTES_DO_AVISO_MS = 8_000

/** Quando o servidor parou de responder (Date.now()), ou null se está tudo bem. */
let acordandoDesde: number | null = null
const ouvintesServidor = new Set<() => void>()

function definirAcordandoDesde(valor: number | null) {
  if (acordandoDesde === valor) return
  acordandoDesde = valor
  ouvintesServidor.forEach((avisar) => avisar())
}

export function marcarServidorAcordando() {
  if (acordandoDesde === null) definirAcordandoDesde(Date.now())
}

export function marcarServidorRespondeu() {
  definirAcordandoDesde(null)
}

export const lerAcordandoDesde = () => acordandoDesde

/** Para o useSyncExternalStore: avisa a tela quando o servidor para ou volta a responder. */
export function assinarSituacaoServidor(avisar: () => void) {
  ouvintesServidor.add(avisar)
  return () => {
    ouvintesServidor.delete(avisar)
  }
}

/**
 * Erro 5xx que NÃO veio da nossa Api: a Api sempre responde erros em JSON (ProblemDetails). Uma página HTML de erro
 * é da plataforma (Render, Cloudflare ou o proxy do Vite em desenvolvimento) dizendo que o servidor está fora ou ligando.
 */
function ehFalhaDaPlataforma(resposta: Response) {
  return resposta.status >= 500 && !(resposta.headers.get('content-type') ?? '').includes('json')
}

/** Pergunta à Api se ela já está respondendo (/saude não consulta o banco). Usado pela tela de espera. */
export async function servidorRespondendo(): Promise<boolean> {
  try {
    const resposta = await fetch(enderecoApi('/saude'), { cache: 'no-store', signal: AbortSignal.timeout(20_000) })
    return resposta.ok
  } catch {
    return false
  }
}

const CHAVE_SESSAO = 'c500.sessao'

export interface SessaoSalva {
  token: string
  email: string
  expiraEm: string
}

export function carregarSessao(): SessaoSalva | null {
  try {
    const texto = localStorage.getItem(CHAVE_SESSAO)
    if (!texto) return null
    const sessao = JSON.parse(texto) as SessaoSalva
    return new Date(sessao.expiraEm).getTime() > Date.now() ? sessao : null
  } catch {
    return null
  }
}

export function salvarSessao(sessao: SessaoSalva | null) {
  try {
    if (sessao) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao))
    else localStorage.removeItem(CHAVE_SESSAO)
  } catch {
    /* navegador sem armazenamento: o login vale só enquanto a página estiver aberta */
  }
}

export class ErroApi extends Error {
  readonly status: number
  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.status = status
  }
}

/** Chamado quando uma requisição autenticada volta 401 (token vencido). */
let aoExpirarSessao: (() => void) | null = null
export function definirAoExpirarSessao(funcao: (() => void) | null) {
  aoExpirarSessao = funcao
}

let tokenAtual: string | null = carregarSessao()?.token ?? null
export function definirToken(token: string | null) {
  tokenAtual = token
}

const ROTA_LOGIN = '/api/autenticacao/login'

export async function requisitar<T>(caminho: string, opcoes: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  const cabecalhos: Record<string, string> = { Accept: 'application/json' }
  // FormData (envio de foto): o navegador monta o Content-Type com o "boundary" sozinho.
  const ehFormulario = opcoes.corpo instanceof FormData
  if (opcoes.corpo !== undefined && !ehFormulario) cabecalhos['Content-Type'] = 'application/json'
  if (tokenAtual) cabecalhos.Authorization = `Bearer ${tokenAtual}`

  // Resposta demorando demais = servidor provavelmente ligando. Envio de foto fica de fora: ele pode demorar de verdade.
  const temporizadorAviso = ehFormulario ? undefined : window.setTimeout(marcarServidorAcordando, ESPERA_ANTES_DO_AVISO_MS)
  let resposta: Response
  try {
    resposta = await fetch(enderecoApi(caminho), {
      method: opcoes.metodo ?? 'GET',
      headers: cabecalhos,
      body: opcoes.corpo === undefined ? undefined : ehFormulario ? (opcoes.corpo as FormData) : JSON.stringify(opcoes.corpo),
    })
  } catch {
    marcarServidorAcordando()
    throw new ErroApi(0, 'Não foi possível conectar ao servidor. Ele pode estar acordando — tente de novo em alguns segundos.')
  } finally {
    window.clearTimeout(temporizadorAviso)
  }

  if (ehFalhaDaPlataforma(resposta)) marcarServidorAcordando()
  else marcarServidorRespondeu()

  if (resposta.status === 401 && tokenAtual && caminho !== ROTA_LOGIN) aoExpirarSessao?.()

  if (!resposta.ok) {
    let mensagem = `Erro ${resposta.status}`
    try {
      const problema = await resposta.json()
      mensagem = problema.detail || problema.title || mensagem
    } catch {
      /* resposta sem JSON */
    }
    if (resposta.status === 401 && caminho !== ROTA_LOGIN) mensagem = 'Sessão expirada. Entre novamente.'
    throw new ErroApi(resposta.status, mensagem)
  }

  if (resposta.status === 204) return undefined as T
  return (await resposta.json()) as T
}
