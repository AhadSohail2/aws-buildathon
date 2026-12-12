import * as React from "react";
import { EmailLayout } from "../components/layout";
import { CtaButton, EmailHeading, Muted, Paragraph } from "../components/ui";

export interface ReauthRequiredEmailProps {
  platform: string;
  reconnectUrl: string;
}

export function ReauthRequiredEmail({
  platform,
  reconnectUrl,
}: ReauthRequiredEmailProps) {
  return (
    <EmailLayout preview={`Reconnect your ${platform} account to keep posting`}>
      <EmailHeading>Reconnect your {platform} account</EmailHeading>
      <Paragraph>
        Your {platform} connection expired, so we&apos;ve paused automation for
        this account. Reconnect to resume miss detection and posting.
      </Paragraph>
      <CtaButton href={reconnectUrl}>Reconnect {platform} →</CtaButton>
      <Muted>
        Until you reconnect, we won&apos;t be able to detect missed days or
        publish on this account.
      </Muted>
    </EmailLayout>
  );
}

export default ReauthRequiredEmail;
