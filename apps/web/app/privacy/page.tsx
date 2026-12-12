import type { Metadata } from "next";
import { LegalPage } from "../_landing/legal";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What CrackAStore collects, why, and who can see it.",
};

export default function PrivacyPage() {
  return (
    <LegalPage kicker="Privacy" title="Your store’s data stays yours.">
      <p>
        CrackAStore is a store builder for sellers in Pakistan. This page says what we collect when you
        open a store, run it, or buy from one, and what we do with it.
      </p>

      <h2>Account</h2>
      <p>
        When you sign up we store your name, email, and a hashed password. We use this to sign you in,
        send account email, and reach you about the service.
      </p>

      <h2>Your store</h2>
      <p>To run the store you create, we store:</p>
      <ul>
        <li>Products, prices, photos, and store pages</li>
        <li>Orders, customers, addresses, and phone numbers your buyers give at checkout</li>
        <li>Cash-on-delivery amounts, dispatch records, and remittance notes</li>
        <li>WhatsApp messages you send through the admin bot</li>
      </ul>
      <p>
        Each store’s data is isolated in the database. Other sellers cannot see it. You can export or
        delete your store from settings, or ask us to delete the account.
      </p>

      <h2>Buyers</h2>
      <p>
        A buyer’s name, phone, address, and order exist so the seller can pack and deliver the parcel.
        Cash on delivery does not ask for a card. If a store turns on online payment, the card is entered
        on the payment provider’s page, not on CrackAStore.
      </p>

      <h2>Who else sees it</h2>
      <p>
        We use a database host and email delivery to run the product. Couriers and WhatsApp see only what
        you send them to ship a parcel or reply to a chat. We do not sell store or buyer data.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about your data: message us on WhatsApp from the <a href="/#contact">contact box</a> on
        the home page.
      </p>
    </LegalPage>
  );
}
