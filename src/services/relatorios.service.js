import { PESO_GRAVIDADE, GRAVIDADES, STATUS_FINAIS, diasDeAtraso } from '../domain/regras.js';

/**
 * Service de relatórios gerenciais: o diferencial ("inovação") do projeto.
 * Transforma a lista de NCs em informação para tomada de decisão:
 * o que está atrasado e quais fornecedores mais geram problemas.
 */
export function createRelatoriosService({ naoConformidadesRepository, agora = () => new Date() }) {
  const repo = naoConformidadesRepository;

  return {
    /**
     * NCs em aberto com prazo estourado.
     * Ordenação: mais dias de atraso primeiro; em caso de empate, a mais grave primeiro.
     * Assim, o topo da lista mostra o que precisa de atenção imediata.
     */
    async vencidas() {
      const hoje = agora();
      const todas = await repo.listar({});
      return todas
        .filter((nc) => !STATUS_FINAIS.includes(nc.status)) // encerradas/canceladas não atrasam
        .map((nc) => ({
          id: nc.id,
          codigo: nc.codigo,
          titulo: nc.titulo,
          fornecedor: nc.fornecedor,
          gravidade: nc.gravidade,
          status: nc.status,
          responsavel: nc.responsavel,
          prazo: nc.prazo,
          diasAtraso: diasDeAtraso(nc.prazo, hoje),
        }))
        .filter((nc) => nc.diasAtraso > 0)
        .sort((a, b) => b.diasAtraso - a.diasAtraso || PESO_GRAVIDADE[b.gravidade] - PESO_GRAVIDADE[a.gravidade]);
    },

    /**
     * Ranking de fornecedores por pontuação ponderada de gravidade
     * (BAIXA=1, MEDIA=3, ALTA=5, CRITICA=10).
     *
     * Por que ponderar? Um fornecedor com 1 NC crítica (10 pontos) é mais preocupante
     * que outro com 3 NCs baixas (3 pontos), mesmo tendo menos ocorrências.
     *
     * Regras:
     * - NCs canceladas não contam (foram abertas por engano ou em duplicidade).
     * - NCs encerradas contam na pontuação (histórico), mas não como "em aberto".
     * - Nomes iguais com maiúsculas/espaços diferentes são agrupados como o mesmo fornecedor.
     */
    async rankingFornecedores() {
      const hoje = agora();
      // Ordena por ordem de abertura: o nome exibido é o da primeira NC registrada do fornecedor.
      const todas = (await repo.listar({})).sort((a, b) => a.id - b.id);
      const grupos = new Map(); // chave = nome normalizado do fornecedor

      for (const nc of todas) {
        if (nc.status === 'CANCELADA') continue;
        const chave = nc.fornecedor.trim().toUpperCase();

        // Primeira NC deste fornecedor: cria o acumulador zerado.
        if (!grupos.has(chave)) {
          grupos.set(chave, {
            fornecedor: nc.fornecedor.trim(),
            total: 0,
            emAberto: 0,
            vencidas: 0,
            porGravidade: Object.fromEntries(GRAVIDADES.map((g) => [g, 0])), // { BAIXA: 0, MEDIA: 0, ... }
            pontuacao: 0,
          });
        }

        // Soma a NC atual nos totais do fornecedor.
        const g = grupos.get(chave);
        g.total += 1;
        g.porGravidade[nc.gravidade] += 1;
        g.pontuacao += PESO_GRAVIDADE[nc.gravidade];
        if (nc.status !== 'ENCERRADA') {
          g.emAberto += 1;
          if (diasDeAtraso(nc.prazo, hoje) > 0) g.vencidas += 1;
        }
      }

      // Maior pontuação primeiro; empate decidido pela quantidade de NCs.
      return [...grupos.values()].sort((a, b) => b.pontuacao - a.pontuacao || b.total - a.total);
    },
  };
}
