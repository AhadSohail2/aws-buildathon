import type { Metadata } from "next";
import { LegalPage } from "../_landing/legal";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms for using CrackAStore to run a cash-on-delivery store.",
};

export default function TermsPage() {
  return (
    <LegalPage kicker="Terms" title="Terms for running your store.">
      <p>
        These terms cover your use of CrackAStore: the admin, your storefront, dispatch, and the WhatsApp
        admin. By creating an account you agree to them.
      </p>

      <h2>Your account</h2>
      <p>
        You need an accurate name and email. Keep your password to yourself. You are responsible for what
        your team does in the store.
      </p>

      <h2>Your store</h2>
      <p>
        You own your products, copy, and customer lists. You are responsible for what you sell, the prices
        you show, and the promises you make to buyers. Do not list anything illegal in Pakistan.
      </p>

      <h2>Cash on delivery</h2>
      <p>
        Buyers pay the rider, not CrackAStore. We record the order and help you pack, label, and track who
        owes you. We do not hold the cash and we do not guarantee a courier will remit it.
      </p>

      <h2>Plans</h2>
      <p>
        The free plan is enough to open a store. Paid plans are billed monthly in Pakistani rupees. You can
        stay on the free plan, or cancel a paid plan before the next month. We may change prices; the price
        you are on stays until the next billing date.
      </p>

      <h2>Acceptable use</h2>
      <ul>
        <li>Do not break into another store or another account</li>
        <li>Do not send spam through WhatsApp or store email</li>
        <li>Do not upload malware or try to overload the service</li>
      </ul>
      <p>We can suspend a store that breaks these rules.</p>

      <h2>The service</h2>
      <p>
        We work to keep CrackAStore available, but we do not promise it will be uninterrupted. The product
        is provided as it is. Our liability for a paid month is limited to the fee you paid us for that month.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms: message us on WhatsApp from the <a href="/#contact">contact box</a> on
        the home page. See also the <a href="/privacy">privacy policy</a>.
      </p>
    </LegalPage>
  );
}
