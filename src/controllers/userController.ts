import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';

export const getUsers = async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '10',
      search = '',
      sortBy = 'createdAt',
      order = 'desc',
    } = req.query;

    const pageNumber = parseInt(page as string);
    const pageSize = parseInt(limit as string);
    const skip = (pageNumber - 1) * pageSize;

    const whereClause: any = {};

    if (search) {
      whereClause.OR = [
        { name: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take: pageSize,
        orderBy: {
          [sortBy as string]: order as 'asc' | 'desc',
        },
        where: whereClause,
        select: {
          id: true,
          name: true,
          email: true,
          role: {
            select: {
              id: true,
              name: true,
            },
          },
          createdAt: true,
        },
      }),
      prisma.user.count({ where: whereClause }),
    ]);

    successResponse(res, {
      page: pageNumber,
      totalPages: Math.ceil(total / pageSize),
      totalItems: total,
      users,
    }, {}, 'Users fetched successfully!', 200);
  } catch (error) {
    console.error('Error fetching users:', error);
    errorResponse(res, {}, error, 'Failed to fetch users', 500);
  }
};