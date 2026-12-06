using Microsoft.AspNetCore.OutputCaching;

namespace Commander500.Api.Comum;

/// <summary>
/// Cache curto das respostas públicas (ranking, estatísticas, páginas de jogador e comandante, regras...).
/// Com muita gente olhando o site ao mesmo tempo, a Api calcula cada resposta uma vez a cada 30 segundos em vez de
/// uma vez por pessoa: menos processamento (o servidor grátis do Render é fraco) e menos consultas ao banco.
/// <list type="bullet">
/// <item>Qualquer alteração feita pelo admin limpa o cache na hora (<see cref="LimparAposAlteracao"/>), então ninguém vê dado velho.</item>
/// <item>Pedidos com login (admin) nunca usam o cache: é o comportamento padrão do cache do ASP.NET Core.</item>
/// <item>As rotas /api/rodadas (ao vivo) ficam de fora: elas levam a hora do servidor que o cronômetro usa para acertar o relógio.</item>
/// </list>
/// </summary>
public static class CachePublico
{
    public const string Politica = "Publico";
    public const string Etiqueta = "publico";
    public static readonly TimeSpan Duracao = TimeSpan.FromSeconds(30);

    public static void Configurar(OutputCacheOptions opcoes) =>
        opcoes.AddPolicy(Politica, politica => politica.Expire(Duracao).Tag(Etiqueta).SetVaryByQuery("*"));

    /// <summary>Filtro do grupo do admin: depois de um POST/PUT/PATCH/DELETE que deu certo, limpa o cache público.</summary>
    public static async ValueTask<object?> LimparAposAlteracao(EndpointFilterInvocationContext contexto, EndpointFilterDelegate proximo)
    {
        var resultado = await proximo(contexto);
        var requisicao = contexto.HttpContext.Request;
        if (!HttpMethods.IsGet(requisicao.Method) && !HttpMethods.IsHead(requisicao.Method))
        {
            var cache = contexto.HttpContext.RequestServices.GetRequiredService<IOutputCacheStore>();
            await cache.EvictByTagAsync(Etiqueta, contexto.HttpContext.RequestAborted);
        }
        return resultado;
    }
}
