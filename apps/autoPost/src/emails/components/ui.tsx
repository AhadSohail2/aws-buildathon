import * as React from "react";
import {
  Button,
  Heading,
  Img,
  Section,
  Text,
} from "@react-email/components";
import { colors } from "./layout";

const headingStyle: React.CSSProperties = {
  fontSize: "24px",
  lineHeight: "32px",
  fontWeight: 700,
  color: colors.ink,
  margin: "8px 0 16px",
};

const paragraphStyle: React.CSSProperties = {
  fontSize: "16px",
  lineHeight: "24px",
  color: colors.ink,
  margin: "0 0 16px",
};

const mutedStyle: React.CSSProperties = {
  fontSize: "14px",
  lineHeight: "20px",
  color: colors.muted,
  margin: "0 0 12px",
};

export function EmailHeading({ children }: { children: React.ReactNode }) {
  return <Heading style={headingStyle}>{children}</Heading>;
}

export function Paragraph({ children }: { children: React.ReactNode }) {
  return <Text style={paragraphStyle}>{children}</Text>;
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <Text style={mutedStyle}>{children}</Text>;
}

export type ButtonVariant = "primary" | "danger" | "neutral";

const buttonBg: Record<ButtonVariant, string> = {
  primary: colors.brand,
  danger: colors.danger,
  neutral: "#374151",
};

export function CtaButton({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: React.ReactNode;
  variant?: ButtonVariant;
}) {
  return (
    <Button
      href={href}
      style={{
        backgroundColor: buttonBg[variant],
        color: colors.brandText,
        fontSize: "16px",
        fontWeight: 600,
        height: "48px",
        lineHeight: "48px",
        borderRadius: "8px",
        textDecoration: "none",
        textAlign: "center",
        display: "inline-block",
        padding: "0 24px",
        margin: "4px 0",
      }}
    >
      {children}
    </Button>
  );
}

/** Two CTA buttons side by side (e.g. Approve / Reject). */
export function ButtonRow({ children }: { children: React.ReactNode }) {
  return (
    <Section style={{ margin: "8px 0 20px" }}>
      <table cellPadding={0} cellSpacing={0} role="presentation">
        <tbody>
          <tr>{children}</tr>
        </tbody>
      </table>
    </Section>
  );
}

export function ButtonCell({ children }: { children: React.ReactNode }) {
  return <td style={{ paddingRight: "12px" }}>{children}</td>;
}

const cardStyle: React.CSSProperties = {
  border: `1px solid ${colors.border}`,
  borderRadius: "10px",
  padding: "16px",
  margin: "0 0 20px",
};

const captionStyle: React.CSSProperties = {
  fontSize: "15px",
  lineHeight: "22px",
  color: colors.ink,
  margin: "0 0 8px",
  whiteSpace: "pre-wrap",
};

const hashtagStyle: React.CSSProperties = {
  fontSize: "14px",
  lineHeight: "20px",
  color: colors.brand,
  margin: 0,
};

export interface PostPreviewProps {
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
}

/** Preview card showing the generated post's image, caption, and hashtags. */
export function PostPreview({
  platform,
  imageUrl,
  caption,
  hashtags,
}: PostPreviewProps) {
  return (
    <Section style={cardStyle}>
      <Text style={{ ...mutedStyle, margin: "0 0 12px", fontWeight: 600 }}>
        {platform} post
      </Text>
      {imageUrl ? (
        <Img
          src={imageUrl}
          alt="Post preview"
          width="100%"
          style={{
            borderRadius: "8px",
            margin: "0 0 12px",
            maxWidth: "100%",
          }}
        />
      ) : null}
      {caption ? <Text style={captionStyle}>{caption}</Text> : null}
      {hashtags && hashtags.length > 0 ? (
        <Text style={hashtagStyle}>
          {hashtags.map((t) => `#${t}`).join(" ")}
        </Text>
      ) : null}
    </Section>
  );
}
