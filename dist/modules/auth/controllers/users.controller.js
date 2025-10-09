"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.completeAzureLogin = exports.azureCallback = exports.azureRedirect = exports.resetPassword = exports.forgotPassword = exports.getUserDetails = exports.signup = exports.login = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const msal_1 = require("../../../middleware/auth/msal");
const db_1 = require("../../../config/db"); // Adjust based on your setup
const response_1 = require("../../../utils/response");
const validators_1 = require("../../../utils/validators");
const statusCodes_1 = require("../../../constants/statusCodes");
const messages_1 = require("../../../constants/messages");
// import { RoleName } from '@prisma/client';
const pkce_1 = require("../../../middleware/auth/pkce");
const msalApp = (0, msal_1.getMsalApp)();
const DEFAULT_ROLE_KEY = process.env.DEFAULT_ROLE_KEY || "TALENT_ACQUISITION";
// Login
const login = async (req, res) => {
    const { email, password } = req.body;
    try {
        // Validate Email ID
        if (!email || !(0, validators_1.isValidEmail)(email)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_EMAIL_ID, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Fetch User with roles
        const user = await db_1.prisma.user.findUnique({
            where: { email, isActive: true },
            include: {
                loginAttempt: true,
                userRoles: {
                    include: {
                        role: {
                            select: {
                                id: true,
                                name: true,
                                key: true,
                                isActive: true
                            }
                        }
                    }
                }
            },
        });
        // Check if user exists
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Check if user has any active roles
        const activeRoles = user.userRoles.filter(ur => ur.role.isActive);
        if (activeRoles.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No active roles assigned to user', statusCodes_1.HTTP_STATUS.FORBIDDEN);
            return;
        }
        // Lock account if user attempts wrong password multiple times
        const attempt = user.loginAttempt;
        if (attempt?.isLocked) {
            const now = new Date();
            if (attempt.lockExpiresAt && attempt.lockExpiresAt > now) {
                const waitTime = Math.ceil((attempt.lockExpiresAt.getTime() - now.getTime()) / 60000);
                (0, response_1.errorResponse)(res, {}, {}, `Account locked. Try again in ${waitTime} minute(s)`, statusCodes_1.HTTP_STATUS.FORBIDDEN);
                return;
            }
            await db_1.prisma.userLoginAttempt.update({
                where: { userId: user.id },
                data: {
                    isLocked: false,
                    failedAttempts: 0,
                    lockExpiresAt: null,
                    lastFailedAt: null,
                },
            });
        }
        // Validate Password
        const isValid = await bcryptjs_1.default.compare(password, user.password);
        if (!isValid) {
            const newAttempts = (attempt?.failedAttempts || 0) + 1;
            if (newAttempts >= 3) {
                const lockUntil = new Date(Date.now() + 10 * 60 * 1000);
                await db_1.prisma.userLoginAttempt.upsert({
                    where: { userId: user.id },
                    update: {
                        failedAttempts: newAttempts,
                        isLocked: true,
                        lockExpiresAt: lockUntil,
                        lastFailedAt: new Date(),
                    },
                    create: {
                        userId: user.id,
                        failedAttempts: newAttempts,
                        isLocked: true,
                        lockExpiresAt: lockUntil,
                        lastFailedAt: new Date(),
                    },
                });
                (0, response_1.errorResponse)(res, {}, {}, 'Account locked due to too many failed login attempts. Try again later.', statusCodes_1.HTTP_STATUS.FORBIDDEN);
                return;
            }
            await db_1.prisma.userLoginAttempt.upsert({
                where: { userId: user.id },
                update: {
                    failedAttempts: newAttempts,
                    lastFailedAt: new Date(),
                },
                create: {
                    userId: user.id,
                    failedAttempts: newAttempts,
                    lastFailedAt: new Date(),
                },
            });
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid Password!', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Reset login attempts on successful login
        await db_1.prisma.userLoginAttempt.upsert({
            where: { userId: user.id },
            update: {
                failedAttempts: 0,
                lastFailedAt: null,
                isLocked: false,
                lockExpiresAt: null,
            },
            create: {
                userId: user.id,
                failedAttempts: 0,
            },
        });
        // Create JWT with user roles
        const roleKeys = activeRoles.map(ur => ur.role.key);
        const token = jsonwebtoken_1.default.sign({
            id: user.id,
            email: user.email,
            roles: roleKeys
        }, process.env.JWT_SECRET, { expiresIn: '7d' });
        // Prepare user data for response
        const userData = {
            id: user.id,
            name: user.name,
            email: user.email,
            roles: activeRoles.map(ur => ({
                id: ur.role.id,
                name: ur.role.name,
                key: ur.role.key
            }))
        };
        (0, response_1.successResponse)(res, { token, user: userData }, {}, 'Login Successfully!', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Login error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.login = login;
// Signup
const signup = async (req, res) => {
    try {
        const { name, email, password, roleKey = 'TALENT_ACQUISITION' } = req.body;
        // Validate Email ID
        if (!email || !(0, validators_1.isValidEmail)(email)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_EMAIL_ID, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const doesUserExist = await db_1.prisma.user.findUnique({ where: { email } });
        if (doesUserExist) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_EXIST, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Validate Password
        if (!password || !(0, validators_1.isValidPassword)(password)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_PASSWORD, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if role exists
        const roleRecord = await db_1.prisma.role.findFirst({
            where: {
                key: roleKey,
                isActive: true
            },
        });
        if (!roleRecord) {
            (0, response_1.errorResponse)(res, {}, {}, `Role '${roleKey}' does not exist or is inactive`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Hash password
        const hashedPassword = await bcryptjs_1.default.hash(password, 10);
        // Create user with role assignment in transaction
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Create user
            const newUser = await tx.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                },
            });
            // Assign role to user
            await tx.userRole.create({
                data: {
                    userId: newUser.id,
                    roleId: roleRecord.id,
                },
            });
            // Return user with roles
            return await tx.user.findUnique({
                where: { id: newUser.id },
                include: {
                    userRoles: {
                        include: {
                            role: {
                                select: {
                                    id: true,
                                    name: true,
                                    key: true
                                }
                            }
                        }
                    }
                },
            });
        });
        if (!result) {
            (0, response_1.errorResponse)(res, {}, {}, 'Failed to create user', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        // Create JWT token
        const roleKeys = result.userRoles.map(ur => ur.role.key);
        const token = jsonwebtoken_1.default.sign({
            id: result.id,
            email: result.email,
            roles: roleKeys
        }, process.env.JWT_SECRET, { expiresIn: '7d' });
        // Prepare user data for response
        const userData = {
            id: result.id,
            name: result.name,
            email: result.email,
            roles: result.userRoles.map(ur => ({
                id: ur.role.id,
                name: ur.role.name,
                key: ur.role.key
            }))
        };
        (0, response_1.successResponse)(res, { token, user: userData }, {}, 'User Created Successfully!', statusCodes_1.HTTP_STATUS.CREATED);
    }
    catch (err) {
        console.error('Signup error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.signup = signup;
// Get User Details
const getUserDetails = async (req, res) => {
    const id = req?.user?.id;
    try {
        if (!id) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID not found', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        const user = await db_1.prisma.user.findUnique({
            where: { id, isActive: true },
            select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
                createdAt: true,
                updatedAt: true,
                userRoles: {
                    include: {
                        role: {
                            select: {
                                id: true,
                                name: true,
                                key: true,
                                isActive: true
                            }
                        }
                    }
                }
            },
        });
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Filter active roles
        const activeRoles = user.userRoles.filter(ur => ur.role.isActive);
        const userData = {
            ...user,
            roles: activeRoles.map(ur => ({
                id: ur.role.id,
                name: ur.role.name,
                key: ur.role.key
            })),
            userRoles: undefined // Remove userRoles from response
        };
        (0, response_1.successResponse)(res, userData, {}, 'User Details Fetched Successfully!', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Get user details error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getUserDetails = getUserDetails;
// Forgot Password
const forgotPassword = async (req, res) => {
    const { email } = req.body;
    try {
        if (!email) {
            (0, response_1.errorResponse)(res, {}, {}, 'Email is Required!', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const user = await db_1.prisma.user.findUnique({
            where: { email, isActive: true }
        });
        // Show generic message regardless
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Generate secure token
        const token = crypto_1.default.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
        // Delete existing tokens
        await db_1.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
        await db_1.prisma.passwordResetToken.create({
            data: {
                userId: user.id,
                token,
                expiresAt,
            },
        });
        const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
        // await sendResetEmail(user.email, resetLink);
        console.log("Password Reset link:", resetLink);
        (0, response_1.successResponse)(res, {}, {}, 'If the email is registered, a password reset link has been sent.', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Forgot password error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.forgotPassword = forgotPassword;
// Reset Password
const resetPassword = async (req, res) => {
    const { token, newPassword } = req.body;
    try {
        // Request payload validation
        if (!token || !newPassword) {
            (0, response_1.errorResponse)(res, {}, {}, 'Token and new password are required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Token Record
        const tokenRecord = await db_1.prisma.passwordResetToken.findUnique({ where: { token } });
        // Check if token record exists and is not expired
        if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
            (0, response_1.errorResponse)(res, {}, {}, 'Reset link is invalid or has expired.', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Validate Password
        if (!newPassword || !(0, validators_1.isValidPassword)(newPassword)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_PASSWORD, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Hash password using bcrypt
        const hashedPassword = await bcryptjs_1.default.hash(newPassword, 10);
        // Update password and delete token in transaction
        await db_1.prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: tokenRecord.userId },
                data: { password: hashedPassword },
            });
            await tx.passwordResetToken.delete({ where: { token } });
            // Reset any login attempts
            await tx.userLoginAttempt.updateMany({
                where: { userId: tokenRecord.userId },
                data: {
                    failedAttempts: 0,
                    isLocked: false,
                    lockExpiresAt: null,
                    lastFailedAt: null,
                },
            });
        });
        (0, response_1.successResponse)(res, {}, {}, 'Password reset successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Reset password error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.resetPassword = resetPassword;
const azureRedirect = async (req, res) => {
    try {
        const state = crypto_1.default.randomBytes(16).toString("hex");
        const isProd = process.env.NODE_ENV === "production";
        const verifier = (0, pkce_1.generateVerifier)(64);
        const challenge = (0, pkce_1.challengeFromVerifier)(verifier);
        const cookieOpts = {
            httpOnly: true,
            sameSite: "lax",
            secure: isProd, // false on localhost
            maxAge: 10 * 60 * 1000,
        };
        res.cookie("msal_state", state, cookieOpts);
        res.cookie("msal_pkce_v", verifier, cookieOpts);
        const msalApp = (0, msal_1.getMsalApp)();
        const redirectUri = process.env.AZURE_REDIRECT_URI;
        if (!redirectUri)
            throw new Error("AZURE_REDIRECT_URI is missing");
        const url = await msalApp.getAuthCodeUrl({
            scopes: msal_1.OIDC_SCOPES,
            redirectUri,
            state,
            codeChallenge: challenge, // HASH(verifier)
            codeChallengeMethod: "S256",
            prompt: "select_account",
        });
        res.redirect(url);
    }
    catch (err) {
        console.error("azureRedirect error:", err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.azureRedirect = azureRedirect;
const azureCallback = async (req, res) => {
    try {
        const { code, state } = req.query;
        const expectedState = req.cookies["msal_state"];
        const verifier = req.cookies["msal_pkce_v"];
        if (!code || !state || state !== expectedState) {
            (0, response_1.errorResponse)(res, {}, {}, "Invalid state or code", statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!verifier) {
            (0, response_1.errorResponse)(res, {}, {}, "Missing PKCE verifier", statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const msalApp = (0, msal_1.getMsalApp)();
        const redirectUri = process.env.AZURE_REDIRECT_URI;
        if (!redirectUri)
            throw new Error("AZURE_REDIRECT_URI is missing");
        const tokenResult = await msalApp.acquireTokenByCode({
            code,
            scopes: msal_1.OIDC_SCOPES,
            redirectUri,
            codeVerifier: verifier, // original verifier
        });
        const claims = tokenResult.idTokenClaims;
        if (!claims) {
            (0, response_1.errorResponse)(res, {}, {}, "Missing ID token claims", statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
        }
        console.log(claims);
        const oid = claims.oid; // stable AAD user id
        const tid = claims.tid; // tenant id
        const email = claims.email || claims.preferred_username || claims.upn || undefined;
        const name = claims.name;
        // Find by Azure OID first; fallback to email
        let user = (await db_1.prisma.user.findFirst({
            where: { azureOid: oid },
            include: {
                userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
            },
        })) ||
            (email
                ? await db_1.prisma.user.findUnique({
                    where: { email },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                })
                : null);
        if (!user) {
            // Create SSO user + default role
            user = await db_1.prisma.$transaction(async (tx) => {
                const defaultRole = await tx.role.findFirst({
                    where: { key: DEFAULT_ROLE_KEY, isActive: true },
                    select: { id: true, name: true, key: true },
                });
                if (!defaultRole)
                    throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);
                const created = await tx.user.create({
                    data: {
                        name: name || email || "Azure User",
                        email: email || "",
                        password: 'Vrize#1232025*', // SSO-only
                        azureOid: oid,
                        azureTid: tid,
                    },
                });
                await tx.userRole.create({ data: { userId: created.id, roleId: defaultRole.id } });
                return tx.user.findUnique({
                    where: { id: created.id },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                });
            });
        }
        else {
            // Link legacy local account if needed
            if (!user.azureOid) {
                user = await db_1.prisma.user.update({
                    where: { id: user.id },
                    data: { azureOid: oid, azureTid: tid },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                });
            }
            // Ensure at least one role
            if (!user.userRoles?.length) {
                const defaultRole = await db_1.prisma.role.findFirst({
                    where: { key: DEFAULT_ROLE_KEY, isActive: true },
                    select: { id: true },
                });
                if (!defaultRole)
                    throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);
                await db_1.prisma.userRole.create({ data: { userId: user.id, roleId: defaultRole.id } });
                user = await db_1.prisma.user.findUnique({
                    where: { id: user.id },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                });
            }
        }
        const roleKeys = user.userRoles.map((ur) => ur.role.key);
        const token = jsonwebtoken_1.default.sign({ id: user.id, email: user.email, roles: roleKeys, provider: "azure", oid, tid }, process.env.JWT_SECRET, { expiresIn: "7d" });
        console.log(token);
        const userData = {
            id: user.id,
            name: user.name,
            email: user.email,
            roles: user.userRoles.map((ur) => ({
                id: ur.role.id,
                name: ur.role.name,
                key: ur.role.key,
            })),
        };
        // clear temp cookies
        res.clearCookie("msal_state");
        res.clearCookie("msal_pkce_v");
        const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
        res.redirect(`${frontendUrl}/login#token=${token}`);
    }
    catch (err) {
        console.error("azureCallback error:", err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.azureCallback = azureCallback;
const completeAzureLogin = async (req, res) => {
    try {
        const tokenResult = req.app.locals.azure;
        if (!tokenResult?.idTokenClaims) {
            (0, response_1.errorResponse)(res, {}, {}, "Missing ID token claims", statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        const claims = tokenResult.idTokenClaims;
        const oid = claims.oid; // stable AAD user id
        const tid = claims.tid; // tenant id
        const email = claims.email || claims.preferred_username || claims.upn || undefined;
        const name = claims.name;
        // Always try OID first (preferred), then email (may be undefined/mutable)
        let user = (await db_1.prisma.user.findFirst({
            where: { azureOid: oid },
            include: {
                userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
            },
        })) ||
            (email
                ? await db_1.prisma.user.findUnique({
                    where: { email },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                })
                : null);
        if (!user) {
            // Create new SSO user + attach default role in a transaction
            user = await db_1.prisma.$transaction(async (tx) => {
                const defaultRole = await tx.role.findFirst({
                    where: { key: DEFAULT_ROLE_KEY, isActive: true },
                    select: { id: true, name: true, key: true },
                });
                if (!defaultRole)
                    throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);
                const created = await tx.user.create({
                    data: {
                        name: name || email || "Azure User",
                        email: email || "",
                        password: '', // SSO only - placeholder password
                        azureOid: oid,
                        azureTid: tid,
                    },
                });
                await tx.userRole.create({
                    data: { userId: created.id, roleId: defaultRole.id },
                });
                return tx.user.findUnique({
                    where: { id: created.id },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                });
            });
        }
        else {
            // Link legacy local account to Azure identity if not already linked
            if (!user.azureOid) {
                user = await db_1.prisma.user.update({
                    where: { id: user.id },
                    data: { azureOid: oid, azureTid: tid },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                });
            }
            // Ensure the user still has at least one active role; if not, attach default
            if (!user.userRoles?.length) {
                const defaultRole = await db_1.prisma.role.findFirst({
                    where: { key: DEFAULT_ROLE_KEY, isActive: true },
                    select: { id: true },
                });
                if (!defaultRole)
                    throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);
                await db_1.prisma.userRole.create({ data: { userId: user.id, roleId: defaultRole.id } });
                user = await db_1.prisma.user.findUnique({
                    where: { id: user.id },
                    include: {
                        userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
                    },
                });
            }
        }
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, "Failed to sign in user", statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        // Create JWT identical to signup: { id, email, roles: string[] }
        const roleKeys = user.userRoles.map((ur) => ur.role.key);
        const token = jsonwebtoken_1.default.sign({ id: user.id, email: user.email, roles: roleKeys, provider: "azure", oid, tid }, process.env.JWT_SECRET, { expiresIn: "7d" });
        // Prepare response user shape identical to signup
        const userData = {
            id: user.id,
            name: user.name,
            email: user.email,
            roles: user.userRoles.map((ur) => ({
                id: ur.role.id,
                name: ur.role.name,
                key: ur.role.key,
            })),
        };
        // Clear temp cookies (use the names you actually set; clearing both is harmless)
        res.clearCookie("msal_state");
        res.clearCookie("msal_pkce");
        res.clearCookie("msal_pkce_v");
        (0, response_1.successResponse)(res, { token, user: userData }, {}, "Login Successfully!", statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (err) {
        console.error("Azure login failed:", err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.completeAzureLogin = completeAzureLogin;
