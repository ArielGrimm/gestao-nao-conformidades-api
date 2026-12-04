/**
 * Leitura e validação das configurações do arquivo .env.
 * Se algo obrigatório estiver faltando, a aplicação nem sobe e mostra o motivo
 * (falhar cedo é melhor do que dar erro só quando alguém chamar a API).
 */
import dotenv from 'dotenv';

dotenv.config(); // carrega as variáveis do .env para process.env

// Sem REPOSITORY definido, usa a memória (não precisa de banco para começar).
const repository = process.env.REPOSITORY ?? 'memory';

if (!['memory', 'supabase'].includes(repository)) {
  throw new Error('REPOSITORY deve ser "memory" ou "supabase".');
}
if (repository === 'supabase' && (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY)) {
  throw new Error('Defina SUPABASE_URL e SUPABASE_KEY no arquivo .env para usar o Supabase.');
}

// Objeto único com as configurações, usado pelo restante do código.
export const env = {
  port: Number(process.env.PORT ?? 3000),
  repository,
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_KEY,
};
