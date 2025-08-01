import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { errorResponse } from '../utils/response';
import { HTTP_STATUS } from '../constants/statusCodes';
import { AUTH_MESSAGES, ERROR_MESSAGES } from '../constants/messages';
import { RoleName } from '@prisma/client';

interface JwtPayload {
  id: string;
  email: string;
  role: RoleName;
}

// Extend Request to include `user`
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export const verifyToken = async(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    errorResponse(res, {}, {}, 'Missing Token!', 401)
    // res.status(401).json({ message: 'Missing token' });
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
    if (!decoded.id) {
      errorResponse(res, {}, {}, 'Invalid Token Payload!', 498);
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
    });

    if (!user) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    req.user = decoded;
    next();
  } catch (err) {
    errorResponse(res, {}, {}, 'Invalid Token!', 498)
    // res.status(403).json({ message: 'Invalid token' });
  }
};

export const isSuperAdmin = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = (req.user as { id: string })?.id;
  
      if (!userId) {
        errorResponse(res, {}, {}, 'Unauthorized: User ID missing', HTTP_STATUS.UNAUTHORIZED)
        // res.status(401).json({ message: 'Unauthorized: User ID missing' });
        return;
      }
  
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { role: true },
      });
  
      if (!user || user.role.name !== RoleName.SUPERADMIN) {
        errorResponse(res, {}, {}, 'Only SuperAdmin allowed', 403)
        // res.status(403).json({ message: 'Only SuperAdmin allowed' });
        return;
      }
  
      next();
    } catch (error) {
      console.error('isSuperAdmin error:', error);
      errorResponse(res, {}, {}, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR)
    //   res.status(500).json({ message: 'Internal server error' });
    }
};

export const requireAuth = (allowedRoles: RoleName[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;

    if (!user || !allowedRoles.includes(user.role)) {
        errorResponse(res, {}, {}, 'Access Denied!', 403)
    //   res.status(403).json({ message: 'Access denied' });
      return;
    }

    next();
  };
};
