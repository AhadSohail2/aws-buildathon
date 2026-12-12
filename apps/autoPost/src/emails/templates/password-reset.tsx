import * as React from "react";
import { EmailLayout } from "../components/layout";
import { CtaButton, EmailHeading, Muted, Paragraph } from "../components/ui";

export interface PasswordResetEmailProps {
  url: string;
}

export function PasswordResetEmail({ url }: PasswordResetEmailProps) {
  return (
    <EmailLayout preview="Reset your Karobar password">
      <EmailHeading>Reset your password</EmailHeading>
      <Paragraph>
        We received a request to reset your password. Click the button below to
        choose a new one.
      </Paragraph>
      <CtaButton href={url}>Reset password</CtaButton>
      <Muted>
        This link expires in 1 hour. If you didn&apos;t request a password
        reset, you can safely ignore this email — your password won&apos;t
        change.
      </Muted>
    </EmailLayout>
  );
}

export default PasswordResetEmail;
