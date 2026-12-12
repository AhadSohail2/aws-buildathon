import { Logo } from "@crackastore/ui";
import { Check, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useId } from "react";

function Ajrak() {
  const id = useId().replace(/:/g, "");
  const stroke = "oklch(0.96 0.015 220)";
  return (
    <svg className="login-ajrak" width="100%" height="16" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width="24" height="16" patternUnits="userSpaceOnUse">
          <path d="M12 2 L20 8 L12 14 L4 8 Z" fill="none" stroke={stroke} strokeWidth="1.25" />
          <path d="M12 5.5 L16 8 L12 10.5 L8 8 Z" fill={stroke} />
          <circle cx="0" cy="8" r="1.4" fill={stroke} />
          <circle cx="24" cy="8" r="1.4" fill={stroke} />
        </pattern>
      </defs>
      <rect width="100%" height="16" fill={`url(#${id})`} />
    </svg>
  );
}

/** Left panel of the Lovable sign-in screen. Decorative; not account data. */
export function LoginStory() {
  return (
    <aside className="login-story">
      <Link href="/" aria-label="CrackAStore home" className="login-brand">
        <Logo onDark className="text-[30px] leading-none font-black" />
      </Link>
      <div className="story-content">
        <span className="login-eyebrow">
          <span className="live-dot" /> Cash on delivery, settled
        </span>
        <h1>Khata saaf.</h1>
        <p className="story-tagline">
          Other tools confirm the order.
          <br />
          We make sure the cash comes back.
        </p>
        <span className="story-urdu" lang="ur" dir="rtl">
          واپس
        </span>
        <div className="login-preview">
          <div className="preview-top">
            <div>
              <strong>Order WP-1047 confirmed. Cash on delivery, Karachi.</strong>
              <small>Example</small>
            </div>
            <span className="preview-badge">
              <Check size={12} aria-hidden /> Confirmed
            </span>
          </div>
          <div className="preview-order">
            <div>
              <small>ORDER WP-1047</small>
              <strong>Hamza Ahmed</strong>
              <span>Karachi · Sage Embroidered Kurta</span>
            </div>
            <strong className="preview-amount">PKR 3,850</strong>
          </div>
          <div className="preview-bot">
            <MessageCircle size={17} aria-hidden />
            <span>“Aaj ki analysis bhejo”</span>
          </div>
        </div>
      </div>
      <Ajrak />
    </aside>
  );
}
