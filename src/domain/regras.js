/**
 * Regras de domínio da Gestão de Não Conformidades (NC).
 * Ficam centralizadas aqui para o grupo ajustar prazos, pesos e o fluxo
 * sem precisar mexer no restante do código.
 */

/** Níveis de gravidade aceitos. */
export const GRAVIDADES = ['BAIXA', 'MEDIA', 'ALTA', 'CRITICA'];

/** Prazo (em dias corridos) para encerrar a NC, conforme a gravidade. */
export const PRAZO_DIAS = { BAIXA: 30, MEDIA: 15, ALTA: 7, CRITICA: 2 };

/** Peso de cada gravidade no ranking de fornecedores (quanto mais grave, mais pesa). */
export const PESO_GRAVIDADE = { BAIXA: 1, MEDIA: 3, ALTA: 5, CRITICA: 10 };

/** Todos os status possíveis de uma NC. */
export const STATUS = ['ABERTA', 'EM_ANALISE', 'ACAO_CORRETIVA', 'ENCERRADA', 'CANCELADA'];

/** Status em que a NC está finalizada: não pode mais ser editada nem mudar de status. */
export const STATUS_FINAIS = ['ENCERRADA', 'CANCELADA'];

/**
 * Fluxo permitido de status (para cada status, para onde ele pode ir):
 *
 *   ABERTA ──> EM_ANALISE ──> ACAO_CORRETIVA ──> ENCERRADA
 *     │            │   ^             │
 *     │            │   └─────────────┘ (ação não resolveu: volta para análise)
 *     └────────────┴──> CANCELADA
 *
 * Qualquer mudança fora desta tabela é recusada pela API (erro 409).
 */
export const TRANSICOES = {
  ABERTA: ['EM_ANALISE', 'CANCELADA'],
  EM_ANALISE: ['ACAO_CORRETIVA', 'CANCELADA'],
  ACAO_CORRETIVA: ['ENCERRADA', 'EM_ANALISE'],
  ENCERRADA: [],
  CANCELADA: [],
};

/** Gera o código legível da NC a partir do id (ex.: 7 -> "NC-00007"). */
export const codigoNc = (id) => `NC-${String(id).padStart(5, '0')}`;

/**
 * Calcula o prazo de encerramento: data de abertura + dias da gravidade.
 * Usa UTC para o resultado não variar conforme o fuso horário do servidor.
 * Retorna só a data, no formato AAAA-MM-DD.
 */
export function calcularPrazo(dataAbertura, gravidade) {
  const data = new Date(dataAbertura);
  data.setUTCDate(data.getUTCDate() + PRAZO_DIAS[gravidade]);
  return data.toISOString().slice(0, 10);
}

/**
 * Dias de atraso em relação ao prazo (0 se ainda está no prazo).
 * Compara apenas as datas (sem horas): a diferença em milissegundos
 * é dividida por 86.400.000 (quantidade de milissegundos em um dia).
 */
export function diasDeAtraso(prazo, hoje) {
  const diff = Date.parse(hoje.toISOString().slice(0, 10)) - Date.parse(prazo);
  return Math.max(0, Math.round(diff / 86_400_000));
}
