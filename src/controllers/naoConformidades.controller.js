import { parseId } from '../utils/validators.js';

/**
 * Controller: camada que conversa com o HTTP.
 * Pega os dados da requisição (params, query, body), chama o service e
 * devolve a resposta com o código HTTP adequado.
 * Não contém regra de negócio: as regras ficam nos services.
 * Erros lançados pelos services seguem para o middleware de erros.
 */
export function createNaoConformidadesController({ naoConformidadesService, relatoriosService }) {
  return {
    // GET /nao-conformidades -> 200 com a lista (filtros chegam em req.query)
    async listar(req, res) {
      res.status(200).json(await naoConformidadesService.listar(req.query));
    },

    // GET /nao-conformidades/:id -> 200 com a NC
    async buscarPorId(req, res) {
      res.status(200).json(await naoConformidadesService.buscarPorId(parseId(req.params.id)));
    },

    // POST /nao-conformidades -> 201 Created + cabeçalho Location com o endereço do novo registro
    async criar(req, res) {
      const nc = await naoConformidadesService.criar(req.body);
      res.status(201).location(`/nao-conformidades/${nc.id}`).json(nc);
    },

    // PUT /nao-conformidades/:id -> 200 (exige todos os campos cadastrais)
    async atualizar(req, res) {
      res.status(200).json(await naoConformidadesService.atualizar(parseId(req.params.id), req.body));
    },

    // PATCH /nao-conformidades/:id -> 200 (altera só os campos enviados)
    async atualizarParcial(req, res) {
      res.status(200).json(await naoConformidadesService.atualizarParcial(parseId(req.params.id), req.body));
    },

    // DELETE /nao-conformidades/:id -> 204 No Content (sucesso sem corpo de resposta)
    async remover(req, res) {
      await naoConformidadesService.remover(parseId(req.params.id));
      res.status(204).send();
    },

    // PATCH /nao-conformidades/:id/status -> 200 com a NC atualizada e o registro de histórico
    async alterarStatus(req, res) {
      res.status(200).json(await naoConformidadesService.alterarStatus(parseId(req.params.id), req.body));
    },

    // GET /nao-conformidades/:id/historico -> 200 com as mudanças de status
    async listarHistorico(req, res) {
      res.status(200).json(await naoConformidadesService.listarHistorico(parseId(req.params.id)));
    },

    // GET /relatorios/vencidas
    async relatorioVencidas(req, res) {
      res.status(200).json(await relatoriosService.vencidas());
    },

    // GET /relatorios/fornecedores
    async relatorioFornecedores(req, res) {
      res.status(200).json(await relatoriosService.rankingFornecedores());
    },
  };
}
