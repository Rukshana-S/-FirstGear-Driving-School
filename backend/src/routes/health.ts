import { Router } from 'express';
import { checkDatabaseHealth } from '../config/database';
import { env } from '../config/env';

const router = Router();

router.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    api: 'ok',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

router.get('/db', async (_req, res) => {
  const result = await checkDatabaseHealth();
  if (!result.healthy) {
    res.status(503).json({
      success: false,
      database: 'disconnected',
      environment: env.nodeEnv,
    });
    return;
  }

  res.status(200).json({
    success: true,
    database: 'connected',
    serverTime: result.serverTime,
    environment: env.nodeEnv,
  });
});

export default router;
