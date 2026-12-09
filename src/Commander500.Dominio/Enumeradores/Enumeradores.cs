namespace Commander500.Dominio.Enumeradores;

// Os enumeradores são gravados no banco e enviados no JSON pelo NOME (ex.: "EmAndamento").

/// <summary>Revisão do deck pelo lojista (spec 4.5). Não bloqueia o uso do deck na rodada.</summary>
public enum SituacaoDeck { Pendente, Aprovado, Reprovado }

/// <summary>Fluxo da rodada (spec 4.6): Rascunho → Sorteada → EmAndamento → Encerrada.</summary>
public enum SituacaoRodada { Rascunho, Sorteada, EmAndamento, Encerrada }

/// <summary>Resultado de uma mesa: um vencedor OU empate (todos recebem pontos de empate).</summary>
public enum ResultadoMesa { Pendente, Vitoria, Empate }

/// <summary>
/// Critérios de desempate do ranking da temporada, aplicados depois dos pontos e na ordem configurada.
/// O nome do jogador é sempre o último critério.
/// </summary>
public enum CriterioDesempate { Vitorias, MenosPartidas, MaisPartidas, Empates, PercentualVitoria }

/// <summary>Como os pontos da temporada são formados.</summary>
public enum ModoPontuacao
{
    /// <summary>Padrão. Cada etapa tem o próprio ranking (pontos das rodadas) e a temporada soma os pontos da colocação
    /// em cada etapa (tabela configurável, ex.: 1º 5, 2º 4, 3º 3, 4º 2, demais 1). Permite a mesa final do top 4.</summary>
    ColocacaoNaEtapa,
    /// <summary>Os pontos de cada rodada (vitória, empate, derrota, bye) somam direto no ranking da temporada.</summary>
    SomaDasRodadas,
}

/// <summary>Como a mesa final (modo por colocação) decide o resultado. Escolhido ao criar a final.</summary>
public enum FormatoFinal
{
    /// <summary>Padrão (decisão de 09/12/2026). Uma mesa e uma partida com o top 4: a ordem de saída da mesa define
    /// do 1º ao 4º lugar da temporada. Não soma pontos; a fase de liga só classifica.</summary>
    MesaUnica,
    /// <summary>Os finalistas jogam N rodadas; a colocação na final vale pontos pela tabela da temporada e soma no total.</summary>
    PorRodadas,
}
