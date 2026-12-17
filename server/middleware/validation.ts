import { Request, Response, NextFunction } from 'express';

export const validateRequest = (validations: any[]) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    for (const validation of validations) {
      await validation.run(req);
    }
    // express-validator errors are handled by a dedicated middleware
    next();
  };
};
