import { FormField, FormSelect, FormTextarea } from "@/components/fields";
import { SUPPLIER_LANGUAGES } from "@/lib/supply/schemas";
import { languageLabel } from "@/lib/dashboard";

type Supplier = { name: string; phone: string; city: string; categories: string[]; language: string; notes: string };

/** Fields shared by "Add supplier" and "Edit supplier". */
export function SupplierFields({ s }: { s?: Supplier }) {
  return (
    <>
      <FormField name="name" label="Name" required defaultValue={s?.name} placeholder="Ali Traders" />
      <FormField
        name="phone"
        label="WhatsApp number"
        required
        defaultValue={s?.phone}
        placeholder="0300 1234567"
        inputMode="tel"
        hint="Pakistani mobile, 03xx or +92"
      />
      <FormField name="city" label="City" required defaultValue={s?.city} placeholder="Faisalabad" />
      <FormSelect
        name="language"
        label="Message language"
        defaultValue={s?.language ?? "roman_urdu"}
        options={SUPPLIER_LANGUAGES.map((l) => ({ value: l, label: languageLabel[l] }))}
      />
      <FormField
        name="categories"
        label="What they supply"
        className="sm:col-span-2"
        defaultValue={s?.categories.join(", ")}
        placeholder="lawn suits, kameez fabric"
        hint="Comma separated"
      />
      <FormTextarea name="notes" label="Notes" className="sm:col-span-2" rows={2} defaultValue={s?.notes} />
    </>
  );
}
