import { AppError } from '../utils/AppError.js';
import {
  textoObrigatorio,
  textoOpcional,
  valorDaLista,
  lancarSeHouverErros,
} from '../utils/validators.js';
import {
  GRAVIDADES,
  STATUS,
  STATUS_FINAIS,
  TRANSICOES,
  calcularPrazo,
  diasDeAtraso,
} from '../domain/regras.js';

/** Campos que o usuário pode informar e alterar. */
const CAMPOS_CADASTRAIS = ['titulo', 'descricao', 'fornecedor', 'produto', 'responsavel', 'gravidade'];

/** Campos controlados pela API: o usuário não pode enviá-los diretamente. */
const CAMPOS_CONTROLADOS = ['status', 'prazo', 'abertoEm', 'encerradoEm'];

/**
 * Service: regras de negócio das Não Conformidades (NC). É o "coração" do sistema.
 *
 * Decisões de projeto:
 * - O STATUS não muda pelo PUT/PATCH: só pela rota de status, que valida o fluxo
 *   e grava o histórico (rastreabilidade de quem mudou o quê e quando).
 * - O PRAZO é calculado pela gravidade (não é informado pelo usuário).
 * - NC encerrada ou cancelada não pode mais ser editada.
 *
 * Recebe o repositório por parâmetro (injeção de dependência), então não sabe
 * se os dados estão na memória ou no Supabase.
 * `agora` devolve a data atual; nos testes é substituída por um relógio controlado.
 */
export function createNaoConformidadesService({ naoConformidadesRepository, agora = () => new Date() }) {
  const repo = naoConformidadesRepository;

  // ---------------------------------------------------------------------------
  // Funções auxiliares (privadas: não são expostas para fora do service)
  // ---------------------------------------------------------------------------

  /**
   * Acrescenta campos calculados na hora da consulta:
   * - vencida: true se a NC está em aberto e passou do prazo;
   * - diasAtraso: quantos dias passou do prazo.
   * Não ficam gravados no banco porque mudam a cada dia.
   */
  function enriquecer(nc) {
    const emAberto = !STATUS_FINAIS.includes(nc.status);
    const atraso = emAberto ? diasDeAtraso(nc.prazo, agora()) : 0;
    return { ...nc, vencida: atraso > 0, diasAtraso: atraso };
  }

  /**
   * Valida os dados cadastrais (usado na criação, no PUT e no PATCH).
   * Também recusa campos controlados pela API, como status e prazo.
   * Os limites de tamanho são os mesmos das colunas do banco (database/schema.sql).
   */
  function validarDadosCadastrais(body = {}) {
    const erros = [];
    for (const campo of CAMPOS_CONTROLADOS) {
      if (campo in body) erros.push(`${campo} não pode ser informado diretamente.`);
    }
    const dados = {
      titulo: textoObrigatorio(body.titulo, 'titulo', erros, 120),
      descricao: textoObrigatorio(body.descricao, 'descricao', erros, 2000),
      fornecedor: textoObrigatorio(body.fornecedor, 'fornecedor', erros, 120),
      produto: textoOpcional(body.produto, 'produto', erros, 120),
      responsavel: textoOpcional(body.responsavel, 'responsavel', erros, 80),
      gravidade: valorDaLista(body.gravidade, 'gravidade', GRAVIDADES, erros),
    };
    lancarSeHouverErros(erros);
    return dados;
  }

  /** Valida os filtros opcionais da listagem (?status=...&gravidade=...&fornecedor=...). */
  function validarFiltros(query = {}) {
    const erros = [];
    const filtros = {};
    if (query.status) filtros.status = valorDaLista(query.status, 'status', STATUS, erros);
    if (query.gravidade) filtros.gravidade = valorDaLista(query.gravidade, 'gravidade', GRAVIDADES, erros);
    if (query.fornecedor) filtros.fornecedor = textoOpcional(query.fornecedor, 'fornecedor', erros, 120);
    lancarSeHouverErros(erros);
    return filtros;
  }

  /** Busca a NC pelo id; se não existir, lança erro 404. */
  async function buscarOuFalhar(id) {
    const nc = await repo.buscarPorId(id);
    if (!nc) throw AppError.notFound('Não conformidade não encontrada.');
    return nc;
  }

  /** Impede alterar NC já finalizada (ENCERRADA ou CANCELADA): erro 409. */
  function garantirEditavel(nc) {
    if (STATUS_FINAIS.includes(nc.status)) {
      throw AppError.conflict(`A NC ${nc.codigo} está ${nc.status} e não pode mais ser alterada.`);
    }
  }

  // ---------------------------------------------------------------------------
  // Operações públicas (chamadas pelo controller)
  // ---------------------------------------------------------------------------
  return {
    /**
     * Lista as NCs. Os filtros de status, gravidade e fornecedor são aplicados
     * pelo repositório (no banco). "vencidas" é filtrado aqui, porque depende da data atual.
     */
    async listar(query = {}) {
      const filtros = validarFiltros(query);
      const lista = (await repo.listar(filtros)).map(enriquecer);
      return query.vencidas === 'true' ? lista.filter((nc) => nc.vencida) : lista;
    },

    async buscarPorId(id) {
      return enriquecer(await buscarOuFalhar(id));
    },

    /** Abre uma NC: começa sempre como ABERTA, com o prazo calculado pela gravidade. */
    async criar(body) {
      const dados = validarDadosCadastrais(body);
      const abertoEm = agora().toISOString();
      const nc = await repo.criar({
        ...dados,
        status: 'ABERTA',
        abertoEm,
        prazo: calcularPrazo(abertoEm, dados.gravidade),
      });
      return enriquecer(nc);
    },

    /** PUT: substitui todos os dados cadastrais (todos os campos obrigatórios precisam vir). */
    async atualizar(id, body) {
      const dados = validarDadosCadastrais(body);
      const atual = await buscarOuFalhar(id);
      garantirEditavel(atual);
      // Se a gravidade mudou, o prazo é recalculado a partir da data de abertura original.
      const prazo = calcularPrazo(atual.abertoEm, dados.gravidade);
      return enriquecer(await repo.atualizar(id, { ...dados, prazo }));
    },

    /**
     * PATCH: atualização parcial. Só os campos enviados mudam.
     *
     * Como funciona:
     * 1. Identifica quais campos cadastrais vieram no corpo.
     * 2. Monta um objeto "combinado": valores atuais da NC + campos enviados por cima.
     * 3. Valida o combinado com as mesmas regras do PUT (não há duas validações diferentes).
     *
     * Campos controlados (status, prazo...) também são copiados para o combinado
     * de propósito, para que a validação os recuse com uma mensagem clara.
     */
    async atualizarParcial(id, body = {}) {
      const camposEnviados = CAMPOS_CADASTRAIS.filter((campo) => campo in body);
      const enviouControlado = CAMPOS_CONTROLADOS.some((campo) => campo in body);
      if (camposEnviados.length === 0 && !enviouControlado) {
        throw AppError.badRequest(`Envie ao menos um destes campos: ${CAMPOS_CADASTRAIS.join(', ')}.`);
      }

      const atual = await buscarOuFalhar(id);
      const combinado = Object.fromEntries(CAMPOS_CADASTRAIS.map((campo) => [campo, atual[campo]]));
      for (const campo of camposEnviados) combinado[campo] = body[campo];
      for (const campo of CAMPOS_CONTROLADOS) {
        if (campo in body) combinado[campo] = body[campo]; // para a validação recusar
      }

      const dados = validarDadosCadastrais(combinado);
      garantirEditavel(atual);
      const prazo = calcularPrazo(atual.abertoEm, dados.gravidade);
      return enriquecer(await repo.atualizar(id, { ...dados, prazo }));
    },

    /**
     * Exclusão física só é permitida enquanto a NC está ABERTA (registro feito por engano).
     * Depois que o tratamento começou, a NC tem histórico e deve ser CANCELADA,
     * para não perder a rastreabilidade.
     */
    async remover(id) {
      const nc = await buscarOuFalhar(id);
      if (nc.status !== 'ABERTA') {
        throw AppError.conflict('Só é possível excluir NC com status ABERTA. Para as demais, use o cancelamento.');
      }
      await repo.remover(id);
    },

    /**
     * Muda o status seguindo o fluxo definido em domain/regras.js (TRANSICOES).
     *
     * Etapas:
     * 1. Valida o formato dos dados enviados (400 se inválidos).
     * 2. Verifica se a transição é permitida a partir do status atual (409 se não for).
     * 3. Verifica as exigências de cada etapa (400 se faltar algo):
     *    - ACAO_CORRETIVA exige causaRaiz;
     *    - ENCERRADA exige acaoCorretiva;
     *    - CANCELADA exige comentario (justificativa).
     *    Causa raiz e ação já registradas antes são reaproveitadas, sem precisar reenviar.
     * 4. Grava status + histórico juntos no repositório (operação atômica).
     */
    async alterarStatus(id, body = {}) {
      // 1. Formato dos dados
      const erros = [];
      const statusNovo = valorDaLista(body.status, 'status', STATUS, erros);
      const comentario = textoOpcional(body.comentario, 'comentario', erros, 500);
      const causaRaizInformada = textoOpcional(body.causaRaiz, 'causaRaiz', erros, 1000);
      const acaoInformada = textoOpcional(body.acaoCorretiva, 'acaoCorretiva', erros, 1000);
      lancarSeHouverErros(erros);

      // 2. Transição permitida?
      const nc = await buscarOuFalhar(id);
      if (!TRANSICOES[nc.status].includes(statusNovo)) {
        throw AppError.conflict(
          `Transição ${nc.status} → ${statusNovo} não permitida. Permitidas: ${TRANSICOES[nc.status].join(', ') || 'nenhuma'}.`,
        );
      }

      // 3. Exigências da etapa (?? = usa o valor já gravado se não foi enviado agora)
      const causaRaiz = causaRaizInformada ?? nc.causaRaiz;
      const acaoCorretiva = acaoInformada ?? nc.acaoCorretiva;
      const regras = [];
      if (statusNovo === 'ACAO_CORRETIVA' && !causaRaiz) regras.push('Informe a causaRaiz para seguir para ACAO_CORRETIVA.');
      if (statusNovo === 'ENCERRADA' && !acaoCorretiva) regras.push('Informe a acaoCorretiva para encerrar a NC.');
      if (statusNovo === 'CANCELADA' && !comentario) regras.push('Informe um comentario justificando o cancelamento.');
      lancarSeHouverErros(regras);

      // 4. Grava. statusAnterior vai junto para o repositório conferir se ninguém
      //    mudou o status nesse meio-tempo (controle de concorrência).
      const resultado = await repo.alterarStatus({
        id,
        statusAnterior: nc.status,
        statusNovo,
        comentario,
        causaRaiz,
        acaoCorretiva,
        encerradoEm: STATUS_FINAIS.includes(statusNovo) ? agora().toISOString() : null,
      });
      return { naoConformidade: enriquecer(resultado.naoConformidade), historico: resultado.historico };
    },

    /** Histórico de mudanças de status, do mais antigo para o mais recente. */
    async listarHistorico(id) {
      await buscarOuFalhar(id); // garante 404 se a NC não existir
      return repo.listarHistorico(id);
    },
  };
}
