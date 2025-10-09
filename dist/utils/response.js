"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorResponse = exports.successResponse = void 0;
const successResponse = (res, data, error = {}, message = 'Success', statusCode = 200) => {
    return res.status(statusCode).json({
        success: true,
        data,
        message,
        error
    });
};
exports.successResponse = successResponse;
const errorResponse = (res, data = {}, error = {}, message = 'Something went wrong', statusCode = 500) => {
    return res.status(statusCode).json({
        success: false,
        data,
        message,
        error,
    });
};
exports.errorResponse = errorResponse;
