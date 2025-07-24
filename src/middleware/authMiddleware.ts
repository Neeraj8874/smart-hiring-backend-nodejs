import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { errorResponse } from '../utils/response';

type UserRole = 'SUPER_ADMIN' | 'TA' | 'TA_ADMIN' | 'HIRING_MANAGER' | 'EXECUTIVE';

interface JwtPayload {
  id: string;
  email: string;
  role: UserRole;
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
      errorResponse(res, {}, {}, 'User Not Found!', 404);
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
        errorResponse(res, {}, {}, 'Unauthorized: User ID missing', 401)
        // res.status(401).json({ message: 'Unauthorized: User ID missing' });
        return;
      }
  
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { role: true },
      });
  
      if (!user || user.role.name !== 'SUPER_ADMIN') {
        errorResponse(res, {}, {}, 'Only SuperAdmin allowed', 403)
        // res.status(403).json({ message: 'Only SuperAdmin allowed' });
        return;
      }
  
      next();
    } catch (error) {
      console.error('isSuperAdmin error:', error);
      errorResponse(res, {}, {}, 'Internal server error', 500)
    //   res.status(500).json({ message: 'Internal server error' });
    }
};

export const requireAuth = (allowedRoles: UserRole[]) => {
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
