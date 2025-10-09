"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resourceRoutes = exports.permisissionRoutes = exports.roleRoutes = exports.adminUserRoutes = void 0;
const users_routes_1 = __importDefault(require("./routes/users.routes"));
exports.adminUserRoutes = users_routes_1.default;
const roles_routes_1 = __importDefault(require("./routes/roles.routes"));
exports.roleRoutes = roles_routes_1.default;
const permissions_routes_1 = __importDefault(require("./routes/permissions.routes"));
exports.permisissionRoutes = permissions_routes_1.default;
const resources_routes_1 = __importDefault(require("./routes/resources.routes"));
exports.resourceRoutes = resources_routes_1.default;
