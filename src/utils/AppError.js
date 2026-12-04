/**
 * Erro de negócio com status HTTP associado.
 * Os services lançam AppError quando uma regra é violada, e o middleware
 * de erros (middlewares/errorHandler.js) transforma isso na resposta HTTP.
 *
 * Códigos usados no projeto:
 *   400 Bad Request -> dados inválidos enviados pelo cliente
 *   404 Not Found   -> registro não existe
 *   409 Conflict    -> a operação conflita com o estado atual (ex.: pular etapa do fluxo)
 */
export class AppError extends Error {
  constructor(message, statusCode = 400, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details; // lista opcional com o detalhe de cada erro de validação
  }

  // Atalhos para criar os erros mais comuns com o código certo.
  static badRequest(message, details) {
    return new AppError(message, 400, details);
  }

  static notFound(message = 'Recurso não encontrado') {
    return new AppError(message, 404);
  }

  static conflict(message) {
    return new AppError(message, 409);
  }
}
