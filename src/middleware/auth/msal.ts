import { ConfidentialClientApplication, Configuration } from "@azure/msal-node";
import dotenv from 'dotenv';
dotenv.config()


let _msalApp: ConfidentialClientApplication | null = null;

function buildConfig(): Configuration {
  const clientId = process.env.AZURE_CLIENT_ID?.trim();
  console.log('c', clientId);
  
  const authority = (process.env.AZURE_AUTHORITY || "").trim() || "https://login.microsoftonline.com/common";
  const clientSecret = process.env.AZURE_CLIENT_SECRET?.trim();

  if (!clientId) throw new Error("AZURE_CLIENT_ID is missing");
  if (!authority) throw new Error("AZURE_AUTHORITY is missing");

  // Ensure exactly one credential
  const hasSecret = !!clientSecret;
  const hasCert = !!process.env.AZURE_CLIENT_CERTIFICATE_PATH || !!process.env.AZURE_CLIENT_CERTIFICATE_THUMBPRINT;
  const hasAssertion = !!process.env.AZURE_CLIENT_ASSERTION;

  const credCount = [hasSecret, hasCert, hasAssertion].filter(Boolean).length;
  if (credCount === 0) {
    throw new Error("No client credential provided. Set AZURE_CLIENT_SECRET or a certificate/assertion.");
  }
  if (credCount > 1) {
    throw new Error("Multiple client credentials detected. Provide exactly one.");
  }

  const auth: Configuration["auth"] = { clientId, authority };

  if (hasSecret) {
    if (!clientSecret) throw new Error("AZURE_CLIENT_SECRET is empty");
    auth.clientSecret = clientSecret;
  }

  return { auth };
}

export function getMsalApp(): ConfidentialClientApplication {
  if (_msalApp) return _msalApp;
  _msalApp = new ConfidentialClientApplication(buildConfig());
  return _msalApp;
}

export const OIDC_SCOPES = ["openid", "profile", "email", "offline_access"];
