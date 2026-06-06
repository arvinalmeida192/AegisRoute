import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';

import { createCacheStore } from '../cache/createCacheStore.js';
import { CacheService } from '../services/CacheService/index.js';
import { requireAdminRoles, requireAuth } from '../middleware/auth/firebaseAuth.js';
import { validateBody } from '../middleware/validate.js';
import { enqueueEnvCacheRefresh } from '../queues/index.js';
import { floodZoneImportSchema, importFloodZone, listFloodZones } from '../spatial/FloodZoneImportService.js';

const router: IRouter = Router();

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const zones = await listFloodZones();
    return res.json({ data: zones });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireAuth(),
  requireAdminRoles('municipal_admin', 'system_admin'),
  validateBody(floodZoneImportSchema),
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as import('../spatial/FloodZoneImportService.js').FloodZoneImportInput;
    const result = await importFloodZone(body);
    const cache = new CacheService(createCacheStore());
    const invalidated = await cache.invalidateAllRoutes();
    void enqueueEnvCacheRefresh({ key: 'flood-zones', invalidated }).catch(() => undefined);
    return res.status(201).json({ data: { ...result, routeCacheInvalidated: invalidated } });
  } catch (err) {
    return next(err);
  }
  },
);

export { router as floodZonesRouter };
