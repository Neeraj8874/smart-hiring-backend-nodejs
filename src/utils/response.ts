import { Response } from 'express';

interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  error?: any;
}

export const successResponse = <T>(
  res: Response,
  data: T,
  error: any = {},
  message = 'Success',
  statusCode = 200
): Response<ApiResponse<T>> => {
  return res.status(statusCode).json({
    success: true,
    data,
    message,
    error
  });
};

export const errorResponse = (
  res: Response,
  data: any = {},
  error: any = {},
  message = 'Something went wrong',
  statusCode = 500
): Response<ApiResponse> => {
  return res.status(statusCode).json({
    success: false,
    data,
    message,
    error,
  });
};
