import { Card, PageHeader, Pill } from "@crackastore/ui";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Section } from "@/components/bits";
import { FormField } from "@/components/fields";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx } from "@/lib/dashboard";
import { aiEnabled } from "@/lib/supply/ai";
import { whatsappMode } from "@/lib/supply/gateway";
import { readSettings } from "@/lib/supply/products";
import { loadDemoAction, settingsAction } from "@/app/supply-actions";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  const ctx = await dashboardCtx("/settings");
  const s = await readSettings(ctx);
  const mode = whatsappMode();
  const ai = aiEnabled();
  const aiProvider = (process.env.AI_PROVIDER ?? "openai").trim().toLowerCase() === "anthropic" ? "Anthropic" : "OpenAI";

  return (
    <>
      <PageHeader eyebrow="Supply chain" title="Settings" />

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title="Quotes and delivery">
          <Card>
            <ActionForm action={settingsAction} className="grid gap-4">
              <label className="flex items-start gap-3 rounded-card border border-line p-4">
                <input type="checkbox" name="storeIntegration" defaultChecked={s.storeIntegration} className="mt-1 size-4" />
                <span>
                  <span className="font-semibold">Link to my Store</span>
                  <span className="block text-sm text-mute">
                    Off: this app keeps its own product list (no Store needed). On: low stock in your Store drafts RFQs here, and received
                    orders add stock to your Store.
                  </span>
                </span>
              </label>
              <FormField
                name="quoteWindowMinutes"
                label="Time suppliers get to quote (minutes)"
                type="number"
                min={1}
                max={10080}
                defaultValue={s.quoteWindowMinutes}
                hint="Default 120 (2 hours). Suppliers who haven't replied by then are marked no reply."
              />
              <FormField name="deliveryCity" label="Delivery city" defaultValue={s.deliveryCity} required />
              <FormField name="deliveryAddress" label="Delivery address (sent with orders)" defaultValue={s.deliveryAddress ?? ""} />
              <div>
                <SubmitButton>Save settings</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </Section>

        <div>
          <Section title="WhatsApp">
            <Card>
              <p className="flex items-center gap-2">
                <Pill tone={mode === "gateway" ? "green" : "gold"}>{mode === "gateway" ? "Sending through WhatsApp" : "Simulate mode"}</Pill>
              </p>
              <p className="mt-2 text-sm text-mute">
                {mode === "gateway"
                  ? "Messages go out from your store's WhatsApp number (connected in Store admin → WhatsApp). Supplier replies come back here."
                  : "Messages are recorded here instead of being sent. Type supplier replies on an RFQ page, or run the simulator script. Set SUPPLY_WHATSAPP_MODE=gateway to send for real."}
              </p>
            </Card>
          </Section>

          <Section title="AI for supplier chats">
            <Card>
              <p className="flex items-center gap-2">
                <Pill tone={ai ? "green" : "neutral"}>{ai ? `On (${aiProvider})` : "Off: rules only"}</Pill>
              </p>
              <p className="mt-2 text-sm text-mute">
                {ai
                  ? "Supplier replies are read by AI, and messages to suppliers are reworded naturally in their language. Prices, quantities and limits always come from you: a reworded message that changes any number is not used."
                  : "Replies are read by the built-in rules (English, Roman Urdu, Urdu). Add AI_API_KEY (and optionally AI_PROVIDER, AI_MODEL) to the root .env to use OpenAI."}
              </p>
            </Card>
          </Section>

          <Section title="Demo data">
            <Card>
              <p className="text-sm text-mute">
                Adds four made-up suppliers (Lahore, Faisalabad, Karachi; Roman Urdu, Urdu and English) and the product “Blue lawn
                kameez, medium” with 3 in stock and an alert at 10. Sets the quote window to 2 minutes. Demo rows are labelled.
              </p>
              <ActionForm action={loadDemoAction} className="mt-4">
                <SubmitButton variant="gold">Load demo data</SubmitButton>
              </ActionForm>
            </Card>
          </Section>
        </div>
      </div>
    </>
  );
}
