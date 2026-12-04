/**
 * Envolve uma função async de rota e repassa qualquer erro para o
 * middleware de erros do Express (via next).
 *
 * Sem isso, o Express 4 não captura erros de funções async e a requisição
 * ficaria travada. Assim evitamos repetir try/catch em cada controller.
 */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
