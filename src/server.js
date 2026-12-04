/**
 * Ponto de entrada da aplicação (executado por "npm start" / "npm run dev").
 * Responsabilidades: ler a configuração, escolher onde os dados serão
 * guardados e colocar o servidor HTTP no ar.
 */
import { env } from './config/env.js';
import { createApp } from './app.js';
import { createMemoryRepositories } from './repositories/memory/index.js';
import { createSupabaseRepositories } from './repositories/supabase/index.js';

// Escolhe o repositório conforme a variável REPOSITORY do .env:
// - "supabase": dados persistidos no PostgreSQL do Supabase;
// - "memory"  : dados em memória (somem ao reiniciar; útil para desenvolver).
// As duas opções têm os mesmos métodos, então o resto do sistema não percebe a troca.
const repositories =
  env.repository === 'supabase'
    ? createSupabaseRepositories({ url: env.supabaseUrl, key: env.supabaseKey })
    : createMemoryRepositories();

const app = createApp(repositories);

// Inicia o servidor e mostra no terminal qual repositório está em uso.
app.listen(env.port, () => {
  console.log(`Servidor rodando na porta ${env.port} (repositório: ${env.repository})`);
});
