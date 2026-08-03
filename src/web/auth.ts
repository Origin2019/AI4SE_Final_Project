import { Request, Response, NextFunction } from 'express';

export function createAuthMiddleware(
  expectedToken: string
): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization;
    if (expectedToken && auth === `Bearer ${expectedToken}`) {
      next();
      return;
    }
    res.status(401).json({ error: 'Unauthorized' });
  };
}