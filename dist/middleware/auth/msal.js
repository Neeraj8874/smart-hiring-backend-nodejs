"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OIDC_SCOPES = void 0;
exports.getMsalApp = getMsalApp;
const msal_node_1 = require("@azure/msal-node");
// Ensure dotenv is loaded in your entry file FIRST: `import 'dotenv/config'`
let _msalApp = null;
function buildConfig() {
    const tenantId = process.env.AZURE_TENANT_ID?.trim();
    const clientId = process.env.AZURE_CLIENT_ID?.trim();
    const clientSecret = process.env.AZURE_CLIENT_SECRET?.trim();
    if (!tenantId)
        throw new Error("AZURE_TENANT_ID is missing");
    if (!clientId)
        throw new Error("AZURE_CLIENT_ID is missing");
    if (!clientSecret)
        throw new Error("AZURE_CLIENT_SECRET is missing");
    const authority = `https://login.microsoftonline.com/${tenantId}`;
    return {
        auth: {
            clientId,
            authority,
            clientSecret, // using secret only
        },
    };
}
function getMsalApp() {
    if (_msalApp)
        return _msalApp;
    _msalApp = new msal_node_1.ConfidentialClientApplication(buildConfig());
    return _msalApp;
}
exports.OIDC_SCOPES = ["openid", "profile", "email", "offline_access"];
