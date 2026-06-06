import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';

import { requireAuth } from '../middleware/auth/firebaseAuth.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { validateQuery } from '../middleware/validateQuery.js';
import { RecentSearchesService } from '../services/user/RecentSearchesService.js';
import { SavedPlacesService } from '../services/user/SavedPlacesService.js';
import { sendProblem, problemFromRequest } from '../utils/problemJson.js';

const router: IRouter = Router();

router.use(requireAuth());

const coordSchema = z.number().min(-180).max(180);

const savedPlaceBodySchema = z.object({
  label: z.string().min(1).max(120),
  address: z.string().min(1).max(500),
  latitude: z.number().min(-90).max(90),
  longitude: coordSchema,
});

const savedPlacePatchSchema = savedPlaceBodySchema.partial();

const listQuerySchema = z.object({
  q: z.string().max(120).optional(),
});

const recentBodySchema = savedPlaceBodySchema;

const idParamsSchema = z.object({
  id: z.string().uuid(),
});

router.get('/saved-places', validateQuery(listQuerySchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { q } = req.query as unknown as z.infer<typeof listQuerySchema>;
    const data = await SavedPlacesService.list(req.auth!.sub, q);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.post('/saved-places', validateBody(savedPlaceBodySchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await SavedPlacesService.create(req.auth!.sub, req.body);
    return res.status(201).json({ data });
  } catch (err) {
    if (err instanceof Error && err.message.includes('limit')) {
      return sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/conflict',
        title: 'Conflict',
        status: 409,
        detail: err.message,
      }));
    }
    return next(err);
  }
});

router.patch('/saved-places/:id', validateParams(idParamsSchema), validateBody(savedPlacePatchSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await SavedPlacesService.update(req.auth!.sub, req.params['id']!, req.body);
    if (!data) {
      return sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/not-found',
        title: 'Not Found',
        status: 404,
        detail: 'Saved place not found',
      }));
    }
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.delete('/saved-places/:id', validateParams(idParamsSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ok = await SavedPlacesService.remove(req.auth!.sub, req.params['id']!);
    if (!ok) {
      return sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/not-found',
        title: 'Not Found',
        status: 404,
        detail: 'Saved place not found',
      }));
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

router.get('/recent-searches', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await RecentSearchesService.list(req.auth!.sub);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.post('/recent-searches', validateBody(recentBodySchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await RecentSearchesService.record(req.auth!.sub, req.body);
    return res.status(201).json({ data });
  } catch (err) {
    return next(err);
  }
});

export { router as userRouter };
