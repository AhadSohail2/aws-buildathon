import * as React from "react";
import { EmailLayout } from "../components/layout";
import { CtaButton, EmailHeading, Muted, Paragraph } from "../components/ui";

export interface PostRejectedEmailProps {
  platform: string;
  studioUrl: string;
}

export function PostRejectedEmail({ platform, studioUrl }: PostRejectedEmailProps) {
  return (
    <EmailLayout preview={`Your ${platform} post was rejected — nothing was published`}>
      <EmailHeading>Post rejected</EmailHeading>
      <Paragraph>
        Got it — we&apos;ve rejected the generated {platform} post and nothing
        was published. Your streak was not affected.
      </Paragraph>
      <Paragraph>
        Want a different angle? Generate a fresh post anytime in the AI Studio.
      </Paragraph>
      <CtaButton href={studioUrl}>Create a new post</CtaButton>
      <Muted>
        Tip: telling us why you rejected it helps the AI match your brand better
        next time.
      </Muted>
    </EmailLayout>
  );
}

export default PostRejectedEmail;
