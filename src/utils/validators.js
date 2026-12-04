import { AppError } from './AppError.js';

/**
 * Funções de validação de entrada, reaproveitadas pelos services.
 *
 * Padrão adotado: em vez de parar no primeiro erro, cada função adiciona a
 * mensagem em um array `erros`. No final, lancarSeHouverErros() devolve TODOS
 * os problemas de uma vez, e o usuário corrige tudo numa só tentativa.
 */

/** Converte o :id da URL em número e garante que é um inteiro positivo. */
export function parseId(valor) {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) {
    throw AppError.badRequest('O id deve ser um número inteiro positivo.');
  }
  return id;
}

/** Texto obrigatório: não pode faltar nem ser só espaços. Remove espaços das pontas. */
export function textoObrigatorio(valor, campo, erros, max = 120) {
  if (typeof valor !== 'string' || valor.trim() === '') {
    erros.push(`${campo} é obrigatório.`);
    return undefined;
  }
  return limitarTamanho(valor.trim(), campo, erros, max);
}

/** Texto opcional: vazio vira null; se vier preenchido, precisa ser texto dentro do limite. */
export function textoOpcional(valor, campo, erros, max = 120) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string') {
    erros.push(`${campo} deve ser um texto.`);
    return undefined;
  }
  return limitarTamanho(valor.trim(), campo, erros, max);
}

/** Valor que precisa estar numa lista fixa (ex.: gravidade). Aceita minúsculas e converte para maiúsculas. */
export function valorDaLista(valor, campo, lista, erros) {
  const normalizado = typeof valor === 'string' ? valor.trim().toUpperCase() : undefined;
  if (!lista.includes(normalizado)) {
    erros.push(`${campo} deve ser um destes valores: ${lista.join(', ')}.`);
    return undefined;
  }
  return normalizado;
}

/** Se alguma validação falhou, lança um único erro 400 com a lista completa. */
export function lancarSeHouverErros(erros) {
  if (erros.length > 0) {
    throw AppError.badRequest('Dados inválidos.', erros);
  }
}

/** Auxiliar interna: registra erro se o texto passar do tamanho máximo (mesmo limite do banco). */
function limitarTamanho(texto, campo, erros, max) {
  if (texto.length > max) erros.push(`${campo} deve ter no máximo ${max} caracteres.`);
  return texto;
}
