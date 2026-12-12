# DB_SCHEMA.md

# AutoPost AI - Database Schema

## Overview

This document defines the complete PostgreSQL database design for AutoPost AI.

Design Goals:

* Normalize where appropriate
* Support future expansion
* Support multiple platforms
* Support AI learning
* Support analytics
* Support audit history
* Avoid future migrations as much as possible

Database:

```text
PostgreSQL (Neon)
```

ORM:

```text
Prisma
```

---

# Entity Relationship Overview

```text
User
 │
 ├── BrandProfile
 │
 ├── ConnectedAccounts
 │        │
 │        ├── AccountBrandAnalysis
 │        ├── AccountSchedules
 │        ├── ContentPlans
 │        └── PlatformMetrics
 │
 ├── GeneratedPosts
 │        │
 │        ├── PostFeedback
 │        ├── PostEdits
 │        └── GenerationHistory
 │
 ├── MissEvents
 │
 ├── Notifications
 │
 └── AI Memories
```

---

# ENUMS

## Platform

```text
LINKEDIN
INSTAGRAM
FACEBOOK
TWITTER
TIKTOK
```

---

## PostStatus

```text
DRAFT
GENERATED
PENDING_APPROVAL
APPROVED
REJECTED
UPLOADED
FAILED
DELETED
```

---

## ApprovalMode

```text
AUTO_UPLOAD
NOTIFY_AND_WAIT
DRAFT_ONLY
```

---

## GenerationReason

```text
MISSED_POST
MANUAL_GENERATION
CONTENT_PLAN
REGENERATION
```

---

## FeedbackType

```text
WRONG_TONE
WRONG_TOPIC
BAD_IMAGE
TOO_GENERIC
NOT_MY_BRAND
OTHER
```

---

## NotificationType

```text
EMAIL_VERIFICATION
PASSWORD_RESET
APPROVAL_REQUIRED
POST_UPLOADED
UPLOAD_FAILED
ACCOUNT_RECONNECT
DRAFT_CREATED
```

---

## PlanStatus

```text
PENDING
GENERATED
POSTED
COMPLETED
SKIPPED
```

---

# TABLE: users

Purpose:

Main user table.

```sql
id UUID PK

email TEXT UNIQUE
name TEXT

emailVerified BOOLEAN

image TEXT

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

---

# TABLE: brand_profiles

Purpose:

Global brand identity.

One per user.

Stores manually entered business data.

```sql
id UUID PK

userId UUID UNIQUE FK

brandName TEXT

brandDescription TEXT

niche TEXT

globalTone TEXT

logoUrl TEXT

primaryColor TEXT
secondaryColor TEXT

visualStyle TEXT

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

Example:

```text
Brand Name:
Wasif AI

Niche:
Technology

Tone:
Educational
```

---

# TABLE: connected_accounts

Purpose:

Stores connected social accounts.

```sql
id UUID PK

userId UUID FK

platform Platform

platformUserId TEXT

username TEXT

displayName TEXT

profileImage TEXT

accessToken TEXT
refreshToken TEXT

tokenExpiresAt TIMESTAMP

isConnected BOOLEAN

lastSyncAt TIMESTAMP

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

Notes:

Access tokens should be encrypted.

---

# TABLE: account_brand_analyses

Purpose:

Platform-specific AI understanding.

Example:

LinkedIn tone may differ from Instagram tone.

```sql
id UUID PK

accountId UUID FK UNIQUE

inferredTone TEXT

audienceType TEXT

visualStyle TEXT

captionStyle TEXT

averageCaptionLength INT

averageHashtagCount INT

postingFrequency TEXT

ctaStyle TEXT

contentPillars JSONB

commonHashtags JSONB

colorPalette JSONB

analysisSummary TEXT

rawAnalysis JSONB

lastAnalyzedAt TIMESTAMP

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

---

# TABLE: account_schedules

Purpose:

Posting schedule configuration.

One account can have multiple posting days.

```sql
id UUID PK

accountId UUID FK

dayOfWeek INT

scheduledTime TEXT

timezone TEXT

isActive BOOLEAN

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

Example:

```text
Monday
9:00 AM
Asia/Karachi
```

---

# TABLE: account_settings

Purpose:

Platform-specific settings.

```sql
id UUID PK

accountId UUID UNIQUE FK

approvalMode ApprovalMode

autoGenerateEnabled BOOLEAN

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

---

# TABLE: content_plans

Purpose:

Plan container.

```sql
id UUID PK

userId UUID FK

accountId UUID FK

title TEXT

durationDays INT

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

---

# TABLE: content_plan_items

Purpose:

Individual plan entries.

```sql
id UUID PK

planId UUID FK

topic TEXT

goal TEXT

description TEXT

contentType TEXT

suggestedCTA TEXT

scheduledDate DATE

status PlanStatus

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

Example:

```text
Topic:
React Server Actions

Goal:
Educational

Date:
2026-07-01
```

---

# TABLE: generated_posts

Purpose:

Core table.

Stores all AI and manual posts.

Very important table.

```sql
id UUID PK

userId UUID FK

accountId UUID FK

planItemId UUID NULL FK

status PostStatus

generationReason GenerationReason

title TEXT

caption TEXT

description TEXT

hashtags JSONB

cta TEXT

imageUrl TEXT

imagePrompt TEXT

imageStyle TEXT

imageProvider TEXT

platformPostId TEXT

scheduledFor TIMESTAMP

publishedAt TIMESTAMP

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

---

# TABLE: generated_post_metadata

Purpose:

Future AI learning.

Stores additional generation details.

```sql
id UUID PK

postId UUID UNIQUE FK

provider TEXT

model TEXT

tokensUsed INT

latencyMs INT

brandConfidenceScore FLOAT

generationExplanation TEXT

createdAt TIMESTAMP
```

Example:

```text
Generated because:

Today's Plan:
React Hooks

Brand Tone:
Educational

Confidence:
92%
```

---

# TABLE: generation_histories

Purpose:

Audit trail.

Every AI call creates a record.

```sql
id UUID PK

userId UUID FK

postId UUID FK

provider TEXT

model TEXT

prompt TEXT

response TEXT

tokensUsed INT

latencyMs INT

createdAt TIMESTAMP
```

---

# TABLE: post_feedback

Purpose:

Learning system.

```sql
id UUID PK

postId UUID FK

userId UUID FK

feedbackType FeedbackType

comment TEXT

createdAt TIMESTAMP
```

Example:

```text
Feedback:
Too Generic

Comment:
Need more technical depth
```

---

# TABLE: post_edits

Purpose:

Track user changes.

Critical for future learning.

```sql
id UUID PK

postId UUID FK

userId UUID FK

originalCaption TEXT

editedCaption TEXT

originalHashtags JSONB

editedHashtags JSONB

createdAt TIMESTAMP
```

Example:

```text
Original:
Top 5 React Hooks

Edited:
Top 5 Next.js Patterns
```

---

# TABLE: ai_memories

Purpose:

Long-term learning storage.

Most important future table.

Stores learned user preferences.

```sql
id UUID PK

userId UUID FK

accountId UUID NULL FK

memoryType TEXT

memoryValue TEXT

confidence FLOAT

source TEXT

createdAt TIMESTAMP
updatedAt TIMESTAMP
```

Examples:

```text
Prefers Next.js over React

Confidence:
0.91
```

```text
Uses educational tone

Confidence:
0.84
```

---

# TABLE: miss_events

Purpose:

Track missed posting opportunities.

```sql
id UUID PK

userId UUID FK

accountId UUID FK

scheduleId UUID FK

status TEXT

missedAt TIMESTAMP

resolvedAt TIMESTAMP

createdAt TIMESTAMP
```

Status:

```text
PENDING
GENERATING
COMPLETED
FAILED
CANCELLED
```

---

# TABLE: notifications

Purpose:

Track all outgoing notifications.

```sql
id UUID PK

userId UUID FK

type NotificationType

title TEXT

message TEXT

isRead BOOLEAN

sentAt TIMESTAMP

createdAt TIMESTAMP
```

---

# TABLE: platform_metrics

Purpose:

Dashboard analytics.

Periodic snapshots.

```sql
id UUID PK

accountId UUID FK

totalPosts INT

aiPosts INT

manualPosts INT

currentStreak INT

lastPostAt TIMESTAMP

nextScheduledPost TIMESTAMP

pendingApprovals INT

recordedAt TIMESTAMP
```

---

# TABLE: uploaded_media

Purpose:

Future-proof media storage.

Useful when supporting:

* Instagram
* Multiple images
* Carousels

```sql
id UUID PK

postId UUID FK

url TEXT

mimeType TEXT

size BIGINT

provider TEXT

createdAt TIMESTAMP
```

---

# TABLE: refresh_jobs

Purpose:

Track analysis refreshes.

```sql
id UUID PK

accountId UUID FK

startedAt TIMESTAMP

completedAt TIMESTAMP

status TEXT

errorMessage TEXT
```

---

# TABLE: email_logs

Purpose:

Track sent emails.

Useful for debugging.

```sql
id UUID PK

userId UUID FK

type NotificationType

email TEXT

subject TEXT

status TEXT

provider TEXT

sentAt TIMESTAMP
```

---

# Recommended Indexes

## generated_posts

```sql
INDEX(userId)
INDEX(accountId)
INDEX(status)
INDEX(createdAt)
```

---

## content_plan_items

```sql
INDEX(planId)
INDEX(scheduledDate)
INDEX(status)
```

---

## miss_events

```sql
INDEX(accountId)
INDEX(missedAt)
INDEX(status)
```

---

## notifications

```sql
INDEX(userId)
INDEX(isRead)
```

---

## ai_memories

```sql
INDEX(userId)
INDEX(accountId)
INDEX(memoryType)
```

---

# Important Architectural Notes

## Why Separate Brand Tables?

### brand_profiles

Stores:

```text
Identity
```

Examples:

* Brand Name
* Niche
* Description

---

### account_brand_analyses

Stores:

```text
Behavior
```

Examples:

* LinkedIn Tone
* Instagram Tone
* Hashtag Style

This separation prevents duplicated brand data.

---

## Why AI Memories Table Exists

Without it:

AI forgets everything.

With it:

AI can remember:

```text
User prefers:
- Next.js
- Technical content
- Educational style
```

for future generations.

---

## Why Generated Posts Store Everything

Every generated post becomes future training data.

This table powers:

* Recent Posts
* Drafts
* Uploads
* Learning Engine
* Analytics
* Feedback System

It is the heart of the platform.

---

# Phase 2 Additions

Future tables:

```text
team_members

subscriptions

billing_events

trend_signals

competitor_tracking

instagram_carousels

social_comments
```

No existing schema redesign should be required.
