import * as React from "react";
import { Link } from "@react-email/components";
import { EmailLayout } from "../components/layout";
import {
  ButtonCell,
  ButtonRow,
  CtaButton,
  EmailHeading,
  Muted,
  Paragraph,
  PostPreview,
} from "../components/ui";
import { colors } from "../components/layout";

export interface ApprovalRequestEmailProps {
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
  approveUrl: string;
  rejectUrl: string;
  editUrl: string;
  /** Human-readable wait window, e.g. "2 hours". */
  waitWindow: string;
}

export function ApprovalRequestEmail({
  platform,
  imageUrl,
  caption,
  hashtags,
  approveUrl,
  rejectUrl,
  editUrl,
  waitWindow,
}: ApprovalRequestEmailProps) {
  return (
    <EmailLayout preview={`Approve your ${platform} post before it goes live`}>
      <EmailHeading>Your post is ready for review</EmailHeading>
      <Paragraph>
        We detected a missed posting day and generated a {platform} post for
        you. Review it below and choose how to proceed.
      </Paragraph>
      <PostPreview
        platform={platform}
        imageUrl={imageUrl}
        caption={caption}
        hashtags={hashtags}
      />
      <ButtonRow>
        <ButtonCell>
          <CtaButton href={approveUrl} variant="primary">
            Approve &amp; Post
          </CtaButton>
        </ButtonCell>
        <ButtonCell>
          <CtaButton href={rejectUrl} variant="danger">
            Reject
          </CtaButton>
        </ButtonCell>
      </ButtonRow>
      <Paragraph>
        <Link href={editUrl} style={{ color: colors.brand }}>
          Edit this post before posting →
        </Link>
      </Paragraph>
      <Muted>
        If you don&apos;t respond within {waitWindow}, we&apos;ll publish it
        automatically so your streak stays intact.
      </Muted>
    </EmailLayout>
  );
}

export default ApprovalRequestEmail;
