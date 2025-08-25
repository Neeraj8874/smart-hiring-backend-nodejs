import { ConfidentialClientApplication, Configuration } from "@azure/msal-node";
// Ensure dotenv is loaded in your entry file FIRST: `import 'dotenv/config'`

let _msalApp: ConfidentialClientApplication | null = null;

function buildConfig(): Configuration {
  const tenantId = process.env.AZURE_TENANT_ID?.trim();
  const clientId = process.env.AZURE_CLIENT_ID?.trim();
  const clientSecret = process.env.AZURE_CLIENT_SECRET?.trim();

  if (!tenantId) throw new Error("AZURE_TENANT_ID is missing");
  if (!clientId) throw new Error("AZURE_CLIENT_ID is missing");
  if (!clientSecret) throw new Error("AZURE_CLIENT_SECRET is missing");

  const authority = `https://login.microsoftonline.com/${tenantId}`;

  return {
    auth: {
      clientId,
      authority,
      clientSecret, // using secret only
    },
  };
}

export function getMsalApp(): ConfidentialClientApplication {
  if (_msalApp) return _msalApp;
  _msalApp = new ConfidentialClientApplication(buildConfig());
  return _msalApp;
}

export const OIDC_SCOPES = ["openid", "profile", "email", "offline_access"];