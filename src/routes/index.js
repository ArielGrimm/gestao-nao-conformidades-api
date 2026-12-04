import { Router } from 'express';
import { asyncHandler } from '../middlewares/asyncHandler.js';

/**
 * Rotas da API (padrão REST): cada URL + método HTTP aponta para uma função do controller.
 *
 *   GET    /nao-conformidades                 lista (filtros: status, gravidade, fornecedor, vencidas=true)
 *   GET    /nao-conformidades/:id             busca por id
 *   POST   /nao-conformidades                 abre uma NC (prazo calculado pela gravidade)
 *   PUT    /nao-conformidades/:id             atualiza dados cadastrais (todos os campos)
 *   PATCH  /nao-conformidades/:id             atualiza só os campos enviados
 *   DELETE /nao-conformidades/:id             exclui (só se ABERTA)
 *   PATCH  /nao-conformidades/:id/status      muda o status seguindo o fluxo
 *   GET    /nao-conformidades/:id/historico   histórico de status
 *   GET    /relatorios/vencidas               NCs em aberto com prazo estourado
 *   GET    /relatorios/fornecedores           ranking de fornecedores (pontuação por gravidade)
 *
 * Toda função passa pelo asyncHandler para que erros cheguem ao middleware de erros.
 */
export function createRoutes({ naoConformidadesController: c }) {
  const router = Router();

  // CRUD da não conformidade
  router.get('/nao-conformidades', asyncHandler(c.listar));
  router.get('/nao-conformidades/:id', asyncHandler(c.buscarPorId));
  router.post('/nao-conformidades', asyncHandler(c.criar));
  router.put('/nao-conformidades/:id', asyncHandler(c.atualizar));
  router.patch('/nao-conformidades/:id', asyncHandler(c.atualizarParcial));
  router.delete('/nao-conformidades/:id', asyncHandler(c.remover));

  // Fluxo de tratamento: mudança de status e histórico
  router.patch('/nao-conformidades/:id/status', asyncHandler(c.alterarStatus));
  router.get('/nao-conformidades/:id/historico', asyncHandler(c.listarHistorico));

  // Relatórios gerenciais
  router.get('/relatorios/vencidas', asyncHandler(c.relatorioVencidas));
  router.get('/relatorios/fornecedores', asyncHandler(c.relatorioFornecedores));

  return router;
}
