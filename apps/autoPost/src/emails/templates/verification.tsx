import * as React from "react";
import { EmailLayout } from "../components/layout";
import { CtaButton, EmailHeading, Muted, Paragraph } from "../components/ui";

export interface VerificationEmailProps {
  url: string;
}

export function VerificationEmail({ url }: VerificationEmailProps) {
  return (
    <EmailLayout preview="Verify your email address to get started with Karobar Social Sync">
      <EmailHeading>Verify your email</EmailHeading>
      <Paragraph>
        Welcome to Karobar Social Sync. Confirm your email address to activate your
        account and start automating your social presence.
      </Paragraph>
      <CtaButton href={url}>Verify email address</CtaButton>
      <Muted>
        This link expires in 24 hours. If you didn&apos;t create an account, you
        can safely ignore this email.
      </Muted>
    </EmailLayout>
  );
}

export default VerificationEmail;
