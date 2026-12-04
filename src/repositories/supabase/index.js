import { createClient } from '@supabase/supabase-js';
import { AppError } from '../../utils/AppError.js';
import { codigoNc } from '../../domain/regras.js';

/**
 * Repositório usando o Supabase (PostgreSQL na nuvem), como na aula da semana 3.
 * Tem os mesmos métodos do repositório em memória, então os services não
 * percebem a diferença.
 *
 * - O banco usa snake_case (causa_raiz) e a API usa camelCase (causaRaiz):
 *   as funções "para..." abaixo fazem a conversão nos dois sentidos.
 * - O cliente do Supabase monta as consultas de forma parametrizada (sem
 *   concatenar texto em SQL), o que protege contra SQL injection.
 * - Toda chamada devolve { data, error }; verificarErro() trata o error.
 */

/** Converte uma linha da tabela nao_conformidades (banco) para o formato da API. */
const paraNc = (row) =>
  row && {
    id: row.id,
    codigo: codigoNc(row.id), // não fica no banco: é gerado a partir do id
    titulo: row.titulo,
    descricao: row.descricao,
    fornecedor: row.fornecedor,
    produto: row.produto,
    responsavel: row.responsavel,
    gravidade: row.gravidade,
    status: row.status,
    prazo: row.prazo,
    causaRaiz: row.causa_raiz,
    acaoCorretiva: row.acao_corretiva,
    abertoEm: row.aberto_em,
    encerradoEm: row.encerrado_em,
    atualizadoEm: row.atualizado_em,
  };

/** Converte uma linha da tabela historico_status para o formato da API. */
const paraHistorico = (row) =>
  row && {
    id: row.id,
    naoConformidadeId: row.nao_conformidade_id,
    statusAnterior: row.status_anterior,
    statusNovo: row.status_novo,
    comentario: row.comentario,
    criadoEm: row.criado_em,
  };

/**
 * Caminho inverso: converte os dados da API para os nomes das colunas do banco.
 * Só passam os campos do mapa; qualquer outro campo é descartado.
 */
const paraColunas = (dados) => {
  const mapa = {
    titulo: 'titulo',
    descricao: 'descricao',
    fornecedor: 'fornecedor',
    produto: 'produto',
    responsavel: 'responsavel',
    gravidade: 'gravidade',
    status: 'status',
    prazo: 'prazo',
    abertoEm: 'aberto_em',
  };
  return Object.fromEntries(
    Object.entries(dados).filter(([k]) => k in mapa).map(([k, v]) => [mapa[k], v]),
  );
};

/**
 * Escapa os curingas do LIKE (% e _) para o texto digitado ser buscado literalmente.
 * Sem isso, buscar "%" retornaria todos os fornecedores.
 */
const escaparLike = (texto) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Trata o erro retornado pelo Supabase.
 * As mensagens NC_NAO_ENCONTRADA e STATUS_DESATUALIZADO vêm da função SQL
 * alterar_status_nc (database/schema.sql) e viram erros de negócio (404 e 409).
 * Qualquer outro erro vira 500 genérico.
 */
function verificarErro(error) {
  if (!error) return;
  // Não repassa detalhes internos do banco ao cliente; registra no log do servidor.
  console.error('[supabase]', error.code, error.message);
  if (error.message?.includes('NC_NAO_ENCONTRADA')) throw AppError.notFound('Não conformidade não encontrada.');
  if (error.message?.includes('STATUS_DESATUALIZADO')) {
    throw AppError.conflict('O status foi alterado por outra operação. Tente novamente.');
  }
  throw new AppError('Erro ao acessar o banco de dados.', 500);
}

export function createSupabaseRepositories({ url, key }) {
  const supabase = createClient(url, key); // conexão com o projeto (URL + chave do .env)

  const naoConformidadesRepository = {
    /** Lista com filtros opcionais. A consulta é montada aos poucos e só executa no "await". */
    async listar({ status, gravidade, fornecedor } = {}) {
      let query = supabase.from('nao_conformidades').select('*').order('id', { ascending: false });
      if (status) query = query.eq('status', status);
      if (gravidade) query = query.eq('gravidade', gravidade);
      // ilike = LIKE sem diferenciar maiúsculas; os % nas pontas fazem a busca parcial.
      if (fornecedor) query = query.ilike('fornecedor', `%${escaparLike(fornecedor)}%`);
      const { data, error } = await query;
      verificarErro(error);
      return data.map(paraNc);
    },

    /** maybeSingle(): retorna o registro ou null (sem erro) quando o id não existe. */
    async buscarPorId(id) {
      const { data, error } = await supabase.from('nao_conformidades').select('*').eq('id', id).maybeSingle();
      verificarErro(error);
      return paraNc(data);
    },

    /** insert + select().single(): grava e já devolve o registro criado (com id gerado pelo banco). */
    async criar(dados) {
      const { data, error } = await supabase.from('nao_conformidades').insert(paraColunas(dados)).select().single();
      verificarErro(error);
      return paraNc(data);
    },

    /** Atualiza os campos recebidos e registra a data da alteração. */
    async atualizar(id, dados) {
      const { data, error } = await supabase
        .from('nao_conformidades')
        .update({ ...paraColunas(dados), atualizado_em: new Date().toISOString() })
        .eq('id', id)
        .select()
        .maybeSingle();
      verificarErro(error);
      return paraNc(data);
    },

    /** O histórico da NC é apagado junto pelo banco (on delete cascade no schema.sql). */
    async remover(id) {
      const { error } = await supabase.from('nao_conformidades').delete().eq('id', id);
      verificarErro(error);
    },

    /**
     * Chama a função SQL alterar_status_nc (database/schema.sql) via rpc.
     * Por que uma função no banco? Mudar o status e gravar o histórico são duas
     * operações; dentro da função elas rodam numa única transação: ou as duas
     * acontecem, ou nenhuma. A função também trava a linha e confere o status
     * anterior, evitando conflito se duas pessoas alterarem a mesma NC ao mesmo tempo.
     */
    async alterarStatus({ id, statusAnterior, statusNovo, comentario, causaRaiz, acaoCorretiva, encerradoEm }) {
      const { data, error } = await supabase.rpc('alterar_status_nc', {
        p_id: id,
        p_status_anterior: statusAnterior,
        p_status_novo: statusNovo,
        p_comentario: comentario,
        p_causa_raiz: causaRaiz,
        p_acao_corretiva: acaoCorretiva,
        p_encerrado_em: encerradoEm,
      });
      verificarErro(error);
      // A função retorna o registro de histórico criado; depois busca a NC já atualizada.
      const historico = paraHistorico(Array.isArray(data) ? data[0] : data);
      const naoConformidade = await naoConformidadesRepository.buscarPorId(id);
      return { naoConformidade, historico };
    },

    /** Histórico da NC em ordem cronológica. */
    async listarHistorico(id) {
      const { data, error } = await supabase
        .from('historico_status')
        .select('*')
        .eq('nao_conformidade_id', id)
        .order('id');
      verificarErro(error);
      return data.map(paraHistorico);
    },
  };

  return { naoConformidadesRepository };
}
