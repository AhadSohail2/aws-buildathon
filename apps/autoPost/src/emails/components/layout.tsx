import * as React from "react";
import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

const SUPPORT_EMAIL = "support@crackastore.com";

export const colors = {
  bg: "#f4f4f4",
  surface: "#ffffff",
  ink: "#1c1c1c",
  muted: "#6b7280",
  border: "#e5e7eb",
  brand: "#2f5d50",
  brandText: "#ffffff",
  danger: "#b42318",
} as const;

const main: React.CSSProperties = {
  backgroundColor: colors.bg,
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  padding: "24px 0",
};

const container: React.CSSProperties = {
  backgroundColor: colors.surface,
  margin: "0 auto",
  maxWidth: "600px",
  width: "100%",
  borderRadius: "12px",
  overflow: "hidden",
  border: `1px solid ${colors.border}`,
};

const header: React.CSSProperties = {
  padding: "28px 40px 8px",
  textAlign: "center",
};

const logoText: React.CSSProperties = {
  fontSize: "20px",
  fontWeight: 700,
  color: colors.brand,
  margin: 0,
  letterSpacing: "-0.01em",
};

const content: React.CSSProperties = {
  padding: "8px 40px 32px",
};

const footer: React.CSSProperties = {
  padding: "20px 40px 28px",
};

const footerText: React.CSSProperties = {
  fontSize: "12px",
  lineHeight: "18px",
  color: colors.muted,
  margin: "2px 0",
  textAlign: "center",
};

const footerLink: React.CSSProperties = {
  color: colors.muted,
  textDecoration: "underline",
};

export interface EmailLayoutProps {
  preview: string;
  children: React.ReactNode;
  /** Optional unsubscribe URL — only shown for non-critical (non-transactional) emails. */
  unsubscribeUrl?: string;
}

/**
 * Shared shell for all transactional emails.
 * Centered logo header, 600px white body, footer with copyright + support.
 */
export function EmailLayout({ preview, children, unsubscribeUrl }: EmailLayoutProps) {
  const year = new Date().getFullYear();
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Text style={logoText}>Karobar Social Sync</Text>
          </Section>
          <Section style={content}>{children}</Section>
          <Hr style={{ borderColor: colors.border, margin: 0 }} />
          <Section style={footer}>
            <Text style={footerText}>
              &copy; {year} Karobar. All rights reserved.
            </Text>
            <Text style={footerText}>
              Need help?{" "}
              <Link href={`mailto:${SUPPORT_EMAIL}`} style={footerLink}>
                {SUPPORT_EMAIL}
              </Link>
            </Text>
            {unsubscribeUrl ? (
              <Text style={footerText}>
                <Link href={unsubscribeUrl} style={footerLink}>
                  Unsubscribe
                </Link>
              </Text>
            ) : null}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export default EmailLayout;
