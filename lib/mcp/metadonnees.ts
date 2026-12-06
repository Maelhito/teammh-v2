import { origine } from "./jetons";

/** Fiches de découverte OAuth lues par Claude avant de se connecter (RFC 9728 et RFC 8414) */

export function ressourceProtegee(req: Request) {
  const o = origine(req);
  return {
    resource: `${o}/api/mcp`,
    authorization_servers: [o],
    bearer_methods_supported: ["header"],
    scopes_supported: ["mesures"],
    resource_name: "TeamMJ",
  };
}

export function serveurAutorisation(req: Request) {
  const o = origine(req);
  return {
    issuer: o,
    authorization_endpoint: `${o}/api/mcp/oauth/autoriser`,
    token_endpoint: `${o}/api/mcp/oauth/jeton`,
    registration_endpoint: `${o}/api/mcp/oauth/inscription`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["mesures"],
  };
}
