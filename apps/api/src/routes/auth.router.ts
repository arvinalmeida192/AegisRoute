import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';

import { requireAuth } from '../middleware/auth/firebaseAuth.js';
import { authRateLimiter } from '../middleware/authRateLimit.js';
import { UserProfileService } from '../services/user/UserProfileService.js';
import { sendProblem, problemFromRequest } from '../utils/problemJson.js';

const router: IRouter = Router();

router.use(authRateLimiter);

router.get('/me', requireAuth(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const uid = req.auth!.sub;
    const profile = await UserProfileService.getProfile(uid);
    if (!profile) {
      return sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/not-found',
        title: 'Not Found',
        status: 404,
        detail: 'User profile not found',
      }));
    }
    return res.json({ data: profile });
  } catch (err) {
    return next(err);
  }
});

export { router as authRouter };
