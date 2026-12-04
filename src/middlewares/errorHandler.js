import { AppError } from '../utils/AppError.js';

/** Executado quando nenhuma rota corresponde à URL chamada: responde 404. */
export function notFoundHandler(req, res) {
  res.status(404).json({ erro: `Rota ${req.method} ${req.path} não encontrada.` });
}

/**
 * Middleware de erros: transforma qualquer erro em uma resposta JSON padronizada
 * no formato { erro, detalhes }.
 *
 * O Express reconhece um middleware de erro por ter 4 parâmetros (err, req, res, next),
 * por isso o "next" precisa existir mesmo sem ser usado.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Erro de regra de negócio: usa o status e a mensagem definidos no service.
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ erro: err.message, detalhes: err.details });
  }
  // Corpo da requisição com JSON mal formado (ex.: vírgula ou chave faltando).
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido no corpo da requisição.' });
  }
  // Erro inesperado: registra o detalhe só no terminal do servidor e devolve
  // uma mensagem genérica, sem expor informações internas (segurança).
  console.error(err);
  return res.status(500).json({ erro: 'Erro interno do servidor.' });
}
