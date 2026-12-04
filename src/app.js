import express from 'express';
import { createNaoConformidadesService } from './services/naoConformidades.service.js';
import { createRelatoriosService } from './services/relatorios.service.js';
import { createNaoConformidadesController } from './controllers/naoConformidades.controller.js';
import { createRoutes } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

/**
 * Monta a aplicação Express ligando as camadas:
 *   routes -> controllers -> services -> repositories
 *
 * Injeção de dependência: o repositório chega por parâmetro em vez de ser
 * criado aqui dentro. Por isso os testes usam o repositório em memória e a
 * produção usa o Supabase, sem mudar nenhuma linha das regras de negócio.
 *
 * `agora` (opcional) é uma função que devolve a data atual. Os testes passam
 * um "relógio falso" para simular dias passando e testar prazos vencidos.
 */
export function createApp({ naoConformidadesRepository, agora }) {
  // 1) Services (regras de negócio) recebem o repositório.
  const naoConformidadesService = createNaoConformidadesService({ naoConformidadesRepository, agora });
  const relatoriosService = createRelatoriosService({ naoConformidadesRepository, agora });

  // 2) Controller (camada HTTP) recebe os services.
  const naoConformidadesController = createNaoConformidadesController({ naoConformidadesService, relatoriosService });

  const app = express();
  app.disable('x-powered-by'); // não informa ao cliente que o servidor usa Express (boa prática de segurança)
  app.use(express.json({ limit: '100kb' })); // converte o corpo JSON em objeto; limita o tamanho para evitar abuso

  // Rota simples para verificar se a API está no ar.
  app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }));

  // 3) Rotas da API.
  app.use(createRoutes({ naoConformidadesController }));

  // 4) Tratamento de erros: precisa vir DEPOIS das rotas.
  app.use(notFoundHandler); // nenhuma rota atendeu -> 404
  app.use(errorHandler); // qualquer erro lançado vira uma resposta JSON padronizada
  return app;
}
