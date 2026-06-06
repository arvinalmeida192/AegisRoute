import { Router, type IRouter, type Request, type Response } from 'express';

import { getWebSocketHealth } from '../websocket/WebSocketServer.js';

const router: IRouter = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json(getWebSocketHealth());
});

export { router as wsHealthRouter };
