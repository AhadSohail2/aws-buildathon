import { Card, PageHeader } from "@crackastore/ui";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Section, Status } from "@/components/bits";
import { CopyBox } from "@/components/copy-box";
import { PageFallback } from "@/components/page-fallback";
import { supplyChainAppUrl } from "@/lib/auth";
import { dashboardCtx, when } from "@/lib/dashboard";
import { listApiKeys } from "@/lib/supply/apiKeys";
import { revokeApiKeyAction } from "@/app/supply-actions";
import { CreateKeyForm } from "@/components/create-key-form";

export const metadata = { title: "API keys & MCP" };

const TOOLS = [
  ["list_suppliers", "Suppliers, by category or city"],
  ["get_supplier", "One supplier with products and last prices"],
  ["list_rfqs", "RFQs by status"],
  ["get_rfq_status", "Quotes so far, who hasn't replied, time left"],
  ["compare_quotes", "Landed totals and the recommendation"],
  ["list_purchase_orders", "Orders by status"],
  ["get_low_stock_products", "Products at or below their alert level"],
  ["add_supplier", "Add a supplier (does not message them)"],
  ["create_rfq_draft", "Prepare an RFQ; you approve before it is sent"],
  ["request_order_approval", "Prepare an order; you approve before it is placed"],
  ["cancel_rfq", "Cancel an RFQ with no order yet"],
];

export default function ApiKeysPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <ApiKeys />
    </Suspense>
  );
}

async function ApiKeys() {
  const ctx = await dashboardCtx("/settings/api-keys");
  const keys = await listApiKeys(ctx);
  const mcpUrl = `${supplyChainAppUrl()}/api/mcp`;
  const isOwner = ctx.role === "owner";

  return (
    <>
      <PageHeader eyebrow="Connect agents and apps" title="API keys & MCP" />
      <p className="mt-3 max-w-2xl text-sm text-mute">
        A key lets an AI agent (over MCP) or another app (over the REST API) read your supply data and prepare drafts. It can never
        approve anything, message a supplier or place an order: those always wait for you.
      </p>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title="Keys">
          <Card>
            {isOwner ? (
              <CreateKeyForm />
            ) : (
              <p className="text-sm text-mute">Only the store owner can create or revoke keys.</p>
            )}
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {keys.length === 0 ? <li className="py-3 text-sm text-mute">No keys yet.</li> : null}
              {keys.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span>
                    <span className="font-semibold">{k.name}</span> <span className="font-mono text-mute">{k.prefix}…</span>
                    <span className="block text-xs text-mute">
                      Created {when(k.createdAt)}
                      {k.createdBy ? ` by ${k.createdBy}` : ""} · last used {k.lastUsedAt ? when(k.lastUsedAt) : "never"}
                    </span>
                  </span>
                  {k.revokedAt ? (
                    <Status status="cancelled" />
                  ) : isOwner ? (
                    <ActionForm action={revokeApiKeyAction} confirm={`Revoke "${k.name}"? Apps using it stop working at once.`}>
                      <input type="hidden" name="id" value={k.id} />
                      <SubmitButton size="sm" variant="secondary">
                        Revoke
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          </Card>
        </Section>

        <Section title="Connect over MCP">
          <Card className="grid gap-3 text-sm">
            <CopyBox value={mcpUrl} label="Server URL (Streamable HTTP)" />
            <CopyBox value="Authorization: Bearer <your key>" label="Header" />
            <p className="text-mute">Try it with MCP Inspector:</p>
            <CopyBox value={`npx @modelcontextprotocol/inspector --cli ${mcpUrl} --transport http --header "Authorization: Bearer <your key>" --method tools/list`} label="Command" />
            <p className="text-mute">REST: the same key works on {supplyChainAppUrl()}/api/supply/… (suppliers, rfqs, purchase-orders, low-stock).</p>
          </Card>
          <Card className="mt-4">
            <p className="font-semibold">Tools</p>
            <ul className="mt-2 grid gap-1.5 text-sm">
              {TOOLS.map(([name, what]) => (
                <li key={name}>
                  <span className="font-mono">{name}</span> <span className="text-mute">· {what}</span>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      </div>
    </>
  );
}
