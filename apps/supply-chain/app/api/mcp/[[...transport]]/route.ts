import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { MCP_INSTRUCTIONS, registerSupplyTools } from "@/lib/mcp/server";
import { resolveApiKey } from "@/lib/supply/apiKeys";

/**
 * MCP server (Streamable HTTP, stateless) at /api/mcp.
 * Auth: "Authorization: Bearer <merchant API key>" (create one at
 * /settings/api-keys). Calls without a valid key get 401.
 */
const handler = createMcpHandler(registerSupplyTools, {
  serverInfo: { name: "crackastore-supply-chain", version: "1.0.0" },
  instructions: MCP_INSTRUCTIONS,
});

const authed = withMcpAuth(
  handler,
  async (_req, token) => {
    const key = await resolveApiKey(token);
    if (!key || !key.scopes.includes("supply")) return undefined;
    return { token: token!, clientId: key.keyId, scopes: key.scopes, extra: { merchantId: key.merchantId } };
  },
  { required: true },
);

export { authed as GET, authed as POST, authed as DELETE };
