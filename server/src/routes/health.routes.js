import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'deploydiff-server',
      environment: env.NODE_ENV,
      database: getDatabaseStatus(),
      githubTokenConfigured: Boolean(env.GITHUB_TOKEN),
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
