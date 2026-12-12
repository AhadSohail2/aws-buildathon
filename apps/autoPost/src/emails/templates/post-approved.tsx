import * as React from "react";
import { EmailLayout } from "../components/layout";
import {
  CtaButton,
  EmailHeading,
  Paragraph,
  PostPreview,
} from "../components/ui";

export interface PostApprovedEmailProps {
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
  viewPostUrl: string;
}

export function PostApprovedEmail({
  platform,
  imageUrl,
  caption,
  hashtags,
  viewPostUrl,
}: PostApprovedEmailProps) {
  return (
    <EmailLayout preview={`Your approved ${platform} post is live`}>
      <EmailHeading>Approved &amp; published ✅</EmailHeading>
      <Paragraph>
        Thanks for approving — your {platform} post is now live.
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

export default PostApprovedEmail;
