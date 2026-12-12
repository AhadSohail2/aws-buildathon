import * as React from "react";
import { EmailLayout } from "../components/layout";
import {
  CtaButton,
  EmailHeading,
  Muted,
  Paragraph,
  PostPreview,
} from "../components/ui";

export interface DraftReadyEmailProps {
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
  reviewUrl: string;
}

export function DraftReadyEmail({
  platform,
  imageUrl,
  caption,
  hashtags,
  reviewUrl,
}: DraftReadyEmailProps) {
  return (
    <EmailLayout preview={`Your ${platform} draft is ready to review`}>
      <EmailHeading>Your draft is ready</EmailHeading>
      <Paragraph>
        We generated a {platform} post for your missed posting day. Nothing has
        been published — review and publish it whenever you&apos;re ready.
      </Paragraph>
      <PostPreview
        platform={platform}
        imageUrl={imageUrl}
        caption={caption}
        hashtags={hashtags}
      />
      <CtaButton href={reviewUrl}>Review your draft</CtaButton>
      <Muted>This draft will stay in your Posts until you publish or delete it.</Muted>
    </EmailLayout>
  );
}

export default DraftReadyEmail;
