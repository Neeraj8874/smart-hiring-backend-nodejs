"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADMIN_MESSAGES = exports.AUTH_MESSAGES = void 0;
exports.AUTH_MESSAGES = {
    LOGIN_SUCCESS: 'Logged in successfully.',
    INVALID_CREDENTIALS: 'Invalid credentials.',
    UNAUTHORIZED: 'Access denied.',
    INVALID_EMAIL_ID: 'Invalid email address',
    USER_NOT_FOUND: 'User not found!',
    INVALID_PASSWORD: 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
    USER_EXIST: 'User already exist!',
};
exports.ADMIN_MESSAGES = {
    ROLE_NOT_FOUND: 'Role does not exist!',
    ROLE_CREATED: "Role created successfully!",
    ROLE_UPDATED: "Role updated successfully!",
    ROLE_DELETED: 'Role deleted successfully!',
    ROLE_ASSIGNED_TO_USERS: 'Role with assigned users cannot be deleted!',
    RESOURCE_FETCHED: "Resource fetched successfully!",
    RESOURCE_CREATED: "Resource created successfully!",
    RESOURCE_UPDATED: "Resource updated successfully!",
    RESOURCE_DELETED: 'Resource deleted successfully!',
};
