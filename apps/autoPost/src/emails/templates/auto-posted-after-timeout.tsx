import * as React from "react";
import { EmailLayout } from "../components/layout";
import {
  CtaButton,
  EmailHeading,
  Muted,
  Paragraph,
  PostPreview,
} from "../components/ui";

export interface AutoPostedAfterTimeoutEmailProps {
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
  viewPostUrl: string;
  waitWindow: string;
}

export function AutoPostedAfterTimeoutEmail({
  platform,
  imageUrl,
  caption,
  hashtags,
  viewPostUrl,
  waitWindow,
}: AutoPostedAfterTimeoutEmailProps) {
  return (
    <EmailLayout preview={`We published your ${platform} post after ${waitWindow}`}>
      <EmailHeading>Posted automatically</EmailHeading>
      <Paragraph>
        We didn&apos;t hear back within {waitWindow}, so we published your{" "}
        {platform} post to keep your streak going.
      </Paragraph>
      <PostPreview
        platform={platform}
        imageUrl={imageUrl}
        caption={caption}
        hashtags={hashtags}
      />
      <CtaButton href={viewPostUrl}>View post</CtaButton>
      <Muted>
        Prefer to review every post first? You can switch this account to Draft
        Only mode in Settings.
      </Muted>
    </EmailLayout>
  );
}

export default AutoPostedAfterTimeoutEmail;
