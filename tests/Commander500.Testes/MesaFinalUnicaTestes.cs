using Commander500.Dominio.Comum;
using Commander500.Dominio.Entidades;
using Commander500.Dominio.Enumeradores;
using Commander500.Dominio.Regras;

namespace Commander500.Testes;

/// <summary>
/// Mesa final única (decisão de 09/12/2026): o top 4 joga uma partida, a ordem de saída da mesa define do 1º ao 4º
/// da temporada e não soma pontos. Do 5º para baixo segue a fase de liga.
/// </summary>
public class MesaFinalUnicaTestes
{
    private const int Pedro = 1, Joao = 2, Miguel = 3, Heitor = 4, Murilo = 5, Gabriel = 6, Laro = 7, Tony = 8, Matheus = 9;

    private static readonly Dictionary<int, string> Nomes = new()
    {
        [Pedro] = "Pedro Alexandre", [Joao] = "João Antônio", [Miguel] = "Miguel", [Heitor] = "Heitor", [Murilo] = "Murilo Silva",
        [Gabriel] = "Gabriel ND", [Laro] = "Laro", [Tony] = "Tony", [Matheus] = "Matheus Máximo",
    };

    private static readonly DateOnly Dia = new(2026, 12, 19);
    private static readonly DateTime Agora = new(2026, 12, 19, 20, 0, 0, DateTimeKind.Utc);
    private static int _proximaRodada = 5000;

    private static Etapa NovaFinal(int id = 2) => new()
    {
        Id = id, Numero = 2, Data = Dia, Final = true, RodadasPrevistas = 1, FormatoFinal = FormatoFinal.MesaUnica,
    };

    private static Rodada NaEtapa(MontadorRodada montador, Etapa etapa)
    {
        var rodada = montador.Montar();
        rodada.IdEtapa = etapa.Id;
        rodada.Etapa = etapa;
        return rodada;
    }

    /// <summary>
    /// Fase de liga (uma etapa): Pedro e João 1º (5 pontos), Miguel 3º (3), Heitor 4º (2), Murilo e Gabriel 5º,
    /// Laro, Tony e Matheus 7º (1 ponto cada).
    /// </summary>
    private static List<Rodada> FaseDeLiga(Etapa etapa) =>
    [
        NaEtapa(new MontadorRodada(_proximaRodada++).Mesa(Pedro, Pedro, Heitor, Laro, Tony).Mesa(Miguel, Joao, Miguel, Gabriel, Matheus).Bye(Murilo), etapa),
        NaEtapa(new MontadorRodada(_proximaRodada++).Mesa(Pedro, Pedro, Murilo, Gabriel, Laro).Mesa(Joao, Joao, Heitor, Tony, Matheus).Bye(Miguel), etapa),
        NaEtapa(new MontadorRodada(_proximaRodada++).Mesa(Joao, Joao, Murilo, Laro, Tony).Mesa(Heitor, Heitor, Pedro, Miguel, Matheus).Bye(Gabriel), etapa),
    ];

    /// <summary>Lança a ordem de saída pelos ids dos jogadores (o primeiro é o 1º).</summary>
    private static void LancarOrdem(Rodada rodada, params int[] jogadoresNaOrdem)
    {
        var mesa = rodada.Mesas.Single();
        var participacoes = jogadoresNaOrdem.Select(id => rodada.Participacoes.Single(p => p.IdJogador == id).Id).ToList();
        FluxoRodada.RegistrarColocacoes(rodada, mesa, participacoes, Agora, "admin");
    }

    [Fact]
    public void Criar_final_de_mesa_unica_tem_uma_rodada_e_aceita_de_2_a_6_finalistas()
    {
        var temporada = new Temporada { Id = 1, DataInicio = new DateOnly(2026, 10, 14) };
        var etapas = new List<Etapa>();

        var final = RegrasEtapa.CriarFinal(temporada, etapas, [], Dia, quantidadeRodadas: 3, quantidadeFinalistas: 4, FormatoFinal.MesaUnica);

        Assert.True(final.EhMesaUnica);
        Assert.Equal(1, final.RodadasPrevistas); // a quantidade informada é ignorada
        Assert.Throws<DadosInvalidosException>(() => RegrasEtapa.CriarFinal(temporada, [], [], Dia, 1, 7, FormatoFinal.MesaUnica));
        Assert.Throws<DadosInvalidosException>(() => RegrasEtapa.CriarFinal(temporada, [], [], Dia, 1, 1, FormatoFinal.MesaUnica));
        Assert.True(RegrasEtapa.CriarFinal(temporada, [], [], Dia, 1, 3, FormatoFinal.MesaUnica).EhMesaUnica);
        Assert.False(RegrasEtapa.CriarFinal(temporada, [], [], Dia, 2, 4).EhMesaUnica); // padrão do domínio: por rodadas
    }

    [Theory]
    [InlineData(4)]
    [InlineData(5)]
    public void Sorteio_da_mesa_unica_poe_todos_na_mesma_mesa_sem_bye(int finalistas)
    {
        var jogadores = Enumerable.Range(1, finalistas).ToArray();
        var rodada = NaEtapa(new MontadorRodada(_proximaRodada++, SituacaoRodada.Rascunho).Bye(jogadores), NovaFinal());

        FluxoRodada.Sortear(rodada, new Dictionary<int, int>(), new GeradorAleatorioComSemente(7));

        var mesa = Assert.Single(rodada.Mesas);
        Assert.Equal(Enumerable.Range(1, finalistas), mesa.Cadeiras.Select(c => c.Numero).Order());
        Assert.Equal(jogadores, mesa.Cadeiras.Select(c => c.Participacao!.IdJogador).Order());
        Assert.All(rodada.Participacoes, p => Assert.False(p.Bye));
        Assert.Equal(SituacaoRodada.Sorteada, rodada.Situacao);
    }

    [Fact]
    public void Sorteio_da_mesa_unica_varia_a_ordem_das_cadeiras()
    {
        var ordens = new HashSet<string>();
        for (var semente = 0; semente < 20; semente++)
        {
            var rodada = NaEtapa(new MontadorRodada(_proximaRodada++, SituacaoRodada.Rascunho).Bye(1, 2, 3, 4), NovaFinal());
            FluxoRodada.Sortear(rodada, new Dictionary<int, int>(), new GeradorAleatorioComSemente(semente));
            ordens.Add(string.Join(",", rodada.Mesas.Single().Cadeiras.OrderBy(c => c.Numero).Select(c => c.Participacao!.IdJogador)));
        }
        Assert.True(ordens.Count > 1);
    }

    [Fact]
    public void Mesa_unica_nao_aceita_vitoria_ou_empate_e_ordem_de_saida_exige_todos_sem_repetir()
    {
        var rodada = NaEtapa(new MontadorRodada(_proximaRodada++, SituacaoRodada.EmAndamento).MesaPendente(Pedro, Joao, Miguel, Heitor), NovaFinal());
        var mesa = rodada.Mesas.Single();
        int Id(int jogador) => rodada.Participacoes.Single(p => p.IdJogador == jogador).Id;

        Assert.Throws<RegraNegocioException>(() => FluxoRodada.RegistrarResultado(rodada, mesa, ResultadoMesa.Vitoria, Id(Pedro), Agora, "admin"));
        Assert.Throws<DadosInvalidosException>(() => FluxoRodada.RegistrarColocacoes(rodada, mesa, [Id(Pedro), Id(Joao), Id(Miguel)], Agora, "admin"));
        Assert.Throws<DadosInvalidosException>(() => FluxoRodada.RegistrarColocacoes(rodada, mesa, [Id(Pedro), Id(Pedro), Id(Miguel), Id(Heitor)], Agora, "admin"));
        Assert.Throws<RegraNegocioException>(() => FluxoRodada.RegistrarColocacoes(rodada, mesa, [Id(Pedro), Id(Joao), Id(Miguel), 99999], Agora, "admin"));

        LancarOrdem(rodada, Heitor, Miguel, Pedro, Joao);

        Assert.Equal(ResultadoMesa.Vitoria, mesa.Resultado);
        Assert.Equal(Id(Heitor), mesa.IdParticipacaoVencedora); // o 1º conta como vitória nas estatísticas
        Assert.Equal([Heitor, Miguel, Pedro, Joao], mesa.Cadeiras.OrderBy(c => c.Colocacao).Select(c => c.Participacao!.IdJogador));
        FluxoRodada.Encerrar(rodada, Agora);
        Assert.Equal(SituacaoRodada.Encerrada, rodada.Situacao);
    }

    [Fact]
    public void Ordem_de_saida_so_vale_na_mesa_final_unica()
    {
        var porRodadas = new Etapa { Id = 3, Final = true, RodadasPrevistas = 2, FormatoFinal = FormatoFinal.PorRodadas };
        var rodada = NaEtapa(new MontadorRodada(_proximaRodada++, SituacaoRodada.EmAndamento).MesaPendente(Pedro, Joao, Miguel, Heitor), porRodadas);
        var ids = rodada.Participacoes.Select(p => p.Id).ToList();

        Assert.Throws<RegraNegocioException>(() => FluxoRodada.RegistrarColocacoes(rodada, rodada.Mesas.Single(), ids, Agora, "admin"));
    }

    [Fact]
    public void Montagem_manual_da_mesa_unica_exige_todos_na_mesma_mesa()
    {
        var rodada = NaEtapa(new MontadorRodada(_proximaRodada++, SituacaoRodada.Rascunho).Bye(Pedro, Joao, Miguel, Heitor), NovaFinal());
        var ids = rodada.Participacoes.Select(p => p.Id).ToList();

        Assert.Throws<RegraNegocioException>(() => FluxoRodada.MontarMesas(rodada, [ids.Take(2).ToList(), ids.Skip(2).ToList()]));
        Assert.Throws<RegraNegocioException>(() => FluxoRodada.MontarMesas(rodada, [ids.Take(3).ToList()]));
        FluxoRodada.MontarMesas(rodada, [ids]);
        Assert.Single(rodada.Mesas);
    }

    [Fact]
    public void Final_unica_define_o_top_4_sem_mudar_os_pontos_e_os_demais_seguem_a_liga()
    {
        var temporada = new Temporada();
        var etapa = new Etapa { Id = 1, Numero = 1, Data = new DateOnly(2026, 12, 12) };
        var final = NovaFinal();
        var rodadas = FaseDeLiga(etapa);
        var rodadaFinal = NaEtapa(new MontadorRodada(_proximaRodada++).MesaPendente(Pedro, Joao, Miguel, Heitor), final);
        LancarOrdem(rodadaFinal, Heitor, Miguel, Pedro, Joao);
        rodadas.Add(rodadaFinal);

        var ranking = CalculadoraRankingTemporada.Calcular(temporada, [etapa, final], rodadas, Nomes);

        Assert.Equal([Heitor, Miguel, Pedro, Joao], ranking.Take(4).Select(l => l.IdJogador));
        Assert.Equal([1, 2, 3, 4], ranking.Take(4).Select(l => l.Posicao));
        Assert.Equal([1, 2, 3, 4], ranking.Take(4).Select(l => l.ColocacaoFinal!.Value));
        Assert.All(ranking.Take(4), l => Assert.False(l.Empatado));
        // Pontos da fase de liga não mudam (a final não soma).
        Assert.Equal(2, ranking.Single(l => l.IdJogador == Heitor).Pontos);
        Assert.Equal(5, ranking.Single(l => l.IdJogador == Pedro).Pontos);
        Assert.All(ranking, l => Assert.Null(l.PontosFinal));
        // A final não conta como etapa disputada nem como 1º lugar de etapa.
        Assert.Equal(1, ranking.Single(l => l.IdJogador == Heitor).Etapas);
        Assert.Equal(0, ranking.Single(l => l.IdJogador == Heitor).PrimeirosLugares);
        // Do 5º para baixo: ordem da liga (Murilo e Gabriel empatados, depois Laro, Tony e Matheus).
        Assert.Equal([5, 5, 7, 7, 7], ranking.Skip(4).Select(l => l.Posicao));
        Assert.Equal([Murilo, Gabriel], ranking.Skip(4).Take(2).Select(l => l.IdJogador).Order());
        Assert.All(ranking.Skip(4), l => Assert.Null(l.ColocacaoFinal));
        // Estatísticas: o 1º conta vitória, os outros derrota.
        var heitor = ranking.Single(l => l.IdJogador == Heitor);
        Assert.Equal((2, 4), (heitor.Vitorias, heitor.Partidas)); // liga: 3 mesas e 1 vitória; final: vitória
        Assert.Equal(2, ranking.Single(l => l.IdJogador == Joao).Derrotas); // 1 na liga + 4º da final (conta derrota)
    }

    [Fact]
    public void Final_unica_sem_resultado_nao_muda_o_ranking()
    {
        var temporada = new Temporada();
        var etapa = new Etapa { Id = 1, Numero = 1, Data = new DateOnly(2026, 12, 12) };
        var final = NovaFinal();
        var rodadas = FaseDeLiga(etapa);
        rodadas.Add(NaEtapa(new MontadorRodada(_proximaRodada++, SituacaoRodada.EmAndamento).MesaPendente(Pedro, Joao, Miguel, Heitor), final));

        var ranking = CalculadoraRankingTemporada.Calcular(temporada, [etapa, final], rodadas, Nomes);

        Assert.Equal([1, 1, 3, 4], ranking.Take(4).Select(l => l.Posicao));
        Assert.Equal([Pedro, Joao], ranking.Take(2).Select(l => l.IdJogador).Order());
        Assert.All(ranking, l => Assert.Null(l.ColocacaoFinal));
    }

    [Fact]
    public void Ranking_da_etapa_final_segue_a_ordem_de_saida()
    {
        var rodada = NaEtapa(new MontadorRodada(_proximaRodada++).MesaPendente(Pedro, Joao, Miguel, Heitor), NovaFinal());
        LancarOrdem(rodada, Joao, Heitor, Pedro, Miguel);

        var ranking = CalculadoraRankingEtapa.Calcular([rodada], Nomes);

        Assert.Equal([Joao, Heitor, Pedro, Miguel], ranking.Select(l => l.IdJogador));
        Assert.Equal([1, 2, 3, 4], ranking.Select(l => l.Posicao));
    }
}
