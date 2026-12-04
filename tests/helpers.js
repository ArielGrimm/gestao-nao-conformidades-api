/**
 * Funções de apoio compartilhadas pelos testes.
 */

/**
 * Relógio controlável ("relógio falso") para simular a passagem do tempo.
 * Começa numa data fixa e só anda quando o teste chama avancarDias().
 * Permite testar prazos vencidos sem esperar dias reais nem depender da data de hoje.
 */
export function criarRelogio(inicio = '2026-11-01T12:00:00.000Z') {
  let atual = new Date(inicio);
  return {
    agora: () => new Date(atual),
    avancarDias(dias) {
      atual = new Date(atual.getTime() + dias * 86_400_000);
    },
  };
}

/**
 * Dados válidos de uma NC. Cada teste sobrescreve só o que interessa,
 * ex.: ncValida({ gravidade: 'CRITICA' }).
 */
export const ncValida = (dados = {}) => ({
  titulo: 'Peça fora de especificação',
  descricao: 'Lote recebido com diâmetro acima da tolerância.',
  fornecedor: 'Metalúrgica Alfa',
  produto: 'Eixo 20mm',
  responsavel: 'Qualidade',
  gravidade: 'ALTA',
  ...dados,
});
