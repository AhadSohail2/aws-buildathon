import * as React from "react";
import { EmailLayout } from "../components/layout";
import {
  CtaButton,
  EmailHeading,
  Paragraph,
  PostPreview,
} from "../components/ui";

export interface AutoPostedEmailProps {
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
  viewPostUrl: string;
}

export function AutoPostedEmail({
  platform,
  imageUrl,
  caption,
  hashtags,
  viewPostUrl,
}: AutoPostedEmailProps) {
  return (
    <EmailLayout preview={`Your ${platform} post is live`}>
      <EmailHeading>Post published 🎉</EmailHeading>
      <Paragraph>
        Your {platform} post went live automatically. Here&apos;s what we
        published on your behalf.
      </Paragraph>
      <PostPreview
        platform={platform}
        imageUrl={imageUrl}
        caption={caption}
        hashtags={hashtags}
      />
      <CtaButton href={viewPostUrl}>View post</CtaButton>
    </EmailLayout>
  );
}

export default AutoPostedEmail;
