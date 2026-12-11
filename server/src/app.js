import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import healthRoutes from './routes/health.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import { createComparisonRouter } from './routes/comparison.routes.js';
import { createDeploymentRouter } from './routes/deployment.routes.js';
import { createRepositoryRouter } from './routes/repository.routes.js';
import { githubService } from './services/github.service.js';

export function createApp(deps = {}) {
  const gh = deps.githubService || githubService;
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: false,
    })
  );

  app.use(
    '/api',
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again later.',
        },
      },
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRoutes);
  app.use('/api/repositories', createRepositoryRouter(gh));
  app.use('/api/deployments', createDeploymentRouter(gh));
  app.use('/api/comparisons', createComparisonRouter(gh));
  app.use('/api/dashboard', dashboardRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
