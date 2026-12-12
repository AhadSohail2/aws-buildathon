# ARCHITECTURE.md

# AutoPost AI - System Architecture

## Purpose

This document describes the complete system architecture of AutoPost AI including:

* Application architecture
* AI architecture
* Background jobs
* Workflow orchestration
* Social platform integrations
* Content generation pipelines
* Approval system
* Learning system
* Notification system
* Data flow

This document should be treated as the source of truth for how the entire application operates internally.

---

# High Level Architecture

```text
User
 │
 ▼
Next.js Application
 │
 ├── Better Auth
 ├── Prisma
 ├── Neon PostgreSQL
 ├── Trigger.dev
 ├── OpenAI
 ├── DALL·E 3
 ├── Resend
 ├── AWS S3
 ├── LinkedIn API
 └── Instagram API (Phase 2)
```

---

# Core System Modules

The application consists of 10 major modules.

---

## Module 1

Authentication System

Responsibilities:

* Signup
* Login
* Email Verification
* Session Management
* Password Reset

Technology:

* Better Auth

---

## Module 2

Onboarding System

Responsibilities:

* Collect brand information
* Collect style preferences
* Connect social accounts
* Trigger initial analysis

---

## Module 3

Brand Intelligence Engine

Responsibilities:

* Analyze social content
* Build brand profile
* Extract behavioral patterns
* Generate brand memory

---

## Module 4

Schedule Monitoring Engine

Responsibilities:

* Monitor posting schedules
* Detect missed posting windows

---

## Module 5

Content Generation Engine

Responsibilities:

* Generate captions
* Generate hashtags
* Generate CTA
* Generate images

---

## Module 6

Approval Engine

Responsibilities:

* Manage approval modes
* Manage timeout windows
* Manage publishing decisions

---

## Module 7

Publishing Engine

Responsibilities:

* Publish posts
* Track uploads
* Store platform IDs

---

## Module 8

Learning Engine

Responsibilities:

* Learn from edits
* Learn from rejections
* Learn from feedback

---

## Module 9

Planner Engine

Responsibilities:

* Generate content plans
* Track completion

---

## Module 10

Notification Engine

Responsibilities:

* Send emails
* Send alerts
* Send approval requests

---

# System Flow Overview

```text
User Onboarding
      ↓
Brand Analysis
      ↓
Store Brand Memory
      ↓
User Creates Schedule
      ↓
Schedule Monitoring
      ↓
Miss Detected
      ↓
Generate Content
      ↓
Approval Workflow
      ↓
Publish Content
      ↓
Store Results
      ↓
Learning Engine Updates Memory
```

---

# Onboarding Architecture

## Step 1

User Registration

Creates:

```text
User
```

---

## Step 2

Brand Creation

Creates:

```text
Brand Profile
```

Stores:

* Name
* Description
* Tone
* Niche
* Colors
* Style

---

## Step 3

Social Account Connection

Creates:

```text
Connected Account
```

Stores:

* Platform
* Access Token
* Refresh Token
* Profile Data

---

## Step 4

Brand Analysis Job

Trigger:

```text
Account Connected
```

Creates:

```text
Account Brand Analysis
```

---

# Brand Analysis Architecture

## Purpose

Build a platform-specific understanding of the creator.

---

## Data Sources

Brand Profile

Connected Account

Recent Posts

Images

Captions

Hashtags

---

## Analysis Pipeline

```text
Recent Posts
      ↓
Normalize Data
      ↓
Send To OpenAI
      ↓
Extract Insights
      ↓
Store Analysis
```

---

## OpenAI Analysis Output

Extract:

* Tone
* Caption Length
* CTA Style
* Visual Style
* Color Palette
* Posting Frequency
* Hashtags
* Audience Type
* Content Topics

---

## Storage

Results saved in:

```text
account_brand_analyses
```

---

# Reanalysis System

## Automatic Refresh

Every 10 days.

---

## Manual Refresh

User clicks:

```text
Refresh Analysis
```

---

## Workflow

```text
Trigger Refresh
      ↓
Fetch Latest Posts
      ↓
Analyze Again
      ↓
Update Analysis
```

---

# Content Planning Architecture

## Plan Generation Flow

```text
User
      ↓
Select Platform
      ↓
Select Duration
      ↓
Generate Plan
      ↓
Store Plan Items
```

---

## AI Input

Brand Profile

Platform Analysis

Content History

Existing Plans

---

## AI Output

Topic

Goal

CTA

Description

Date

Content Type

---

## Storage

```text
content_plans
plan_items
```

---

# Schedule Monitoring Architecture

## Purpose

Detect when a scheduled post is missed.

---

## Trigger.dev Job

Runs every few minutes.

---

## Workflow

```text
Find Active Schedules
      ↓
Check Current Time
      ↓
Compare Timezone
      ↓
Check Posting Window
      ↓
Determine Miss Status
```

---

## Validation

Before creating a miss event:

System checks platform.

---

## Example

User Schedule:

```text
Monday
9:00 AM
```

Current Time:

```text
Monday
9:10 AM
```

System checks LinkedIn.

---

## If Post Exists

Stop.

---

## If No Post Exists

Create:

```text
Miss Event
```

Start generation pipeline.

---

# Miss Event Architecture

## Purpose

Single source of truth.

---

## Created Record

Stores:

* User
* Account
* Schedule
* Timestamp
* Status

---

## Status

Pending

Generating

Completed

Cancelled

Failed

---

# Content Generation Architecture

## Trigger

Miss Event Created

---

## Context Assembly

System gathers:

```text
Brand Profile
```

*

```text
Account Analysis
```

*

```text
Content Plan
```

*

```text
Recent Posts
```

*

```text
Learning Memory
```

---

# Context Priority

Priority Order:

1. Content Plan
2. Brand Profile
3. Account Analysis
4. Recent Posts
5. Learning Data

---

## Generation Pipeline

```text
Collect Context
      ↓
Build Prompt
      ↓
Generate Content
      ↓
Generate Image Prompt
      ↓
Generate Image
      ↓
Store Draft
```

---

# AI Prompt Builder

## Responsibilities

Build structured prompts.

---

## Includes

Brand Name

Tone

Audience

Content Topics

Style

Feedback History

Past Edits

Content Plan

Platform

---

# Content Generation Output

Returns:

Caption

Description

Hashtags

CTA

Image Prompt

Reasoning

---

# Image Generation Architecture

## Trigger

Content Generated

---

## Workflow

```text
Generate Image Prompt
      ↓
Send To DALL·E
      ↓
Store Image
      ↓
Save Metadata
```

---

## Metadata Stored

Image URL

Image Prompt

Image Style

Image Provider

---

## Storage

AWS S3

---

# Draft Creation Architecture

Generated content always becomes a draft first.

Even Auto Upload mode stores draft record.

---

## Benefits

Audit trail

History

Regeneration

Learning

---

# Approval Engine Architecture

## Purpose

Determine next action.

---

## Approval Modes

Auto Upload

Notify & Wait

Draft Only

---

# Auto Upload Flow

```text
Draft Created
      ↓
Upload Immediately
      ↓
Send Email
```

---

# Notify & Wait Flow

```text
Draft Created
      ↓
Send Email
      ↓
Wait 2 Hours
      ↓
Decision Check
```

---

## Approved

Upload

---

## Rejected

Cancel

---

## No Response

Upload

---

# Draft Only Flow

```text
Draft Created
      ↓
Wait Forever
```

Until user acts.

---

# Publishing Architecture

## Responsibilities

Upload generated content.

---

## LinkedIn Upload

Workflow:

```text
Draft
      ↓
Format Content
      ↓
LinkedIn API
      ↓
Store Platform Post ID
```

---

## Instagram Upload

Phase 2

Workflow:

```text
Draft
      ↓
Image Upload
      ↓
Caption Upload
      ↓
Publish
```

---

# Post Status Architecture

Every post has status.

---

## Status Values

Draft

Generated

Pending Approval

Approved

Rejected

Uploaded

Failed

Deleted

---

# Recent Posts Architecture

Single content hub.

---

## Data Sources

Generated Posts

Manual Posts

Uploaded Posts

Rejected Posts

---

## Actions

Edit

Approve

Reject

Publish

Duplicate

Delete

Regenerate

---

# AI Studio Architecture

## Manual Generation Flow

```text
User Prompt
      ↓
Generate Content
      ↓
Generate Image
      ↓
Store Draft
```

---

## Post Now

Directly publish.

---

## Save Draft

Store only.

---

## Schedule Later

Future enhancement.

---

# Learning Engine Architecture

## Purpose

Improve future generations.

---

## Sources

Approved Posts

Rejected Posts

User Edits

Feedback

Manual Posts

AI Studio Posts

Content Plans

---

# Learning Workflow

```text
User Action
      ↓
Capture Delta
      ↓
Store Memory
      ↓
Use In Future Prompts
```

---

## Example

Generated:

```text
Top 5 React Hooks
```

Edited:

```text
Top 5 Next.js App Router Patterns
```

Store:

Preference:

```text
Prefers Next.js
```

---

# Feedback Architecture

## Trigger

Post Rejected

Post Edited

Manual Feedback

---

## Types

Wrong Tone

Wrong Topic

Bad Image

Too Generic

Not My Brand

Other

---

## Storage

Saved to:

```text
post_feedback
```

---

# Generation History Architecture

Every AI action creates a history record.

---

## Store

Provider

Model

Prompt

Response

Tokens

Latency

Result

---

## Benefits

Debugging

Analytics

Cost Tracking

Future AI Switching

---

# Dashboard Architecture

Dashboard aggregates:

Connected Accounts

Streak

Pending Approvals

Recent Activity

Upcoming Plans

Post Counts

---

## Refresh Strategy

Cached via Redis.

Periodic sync jobs update metrics.

---

# Notification Architecture

## Email Provider

Resend

---

## Email Types

Verification

Password Reset

Approval Required

Draft Generated

Post Uploaded

Upload Failed

Reconnect Account

---

# Error Handling Architecture

Every job supports:

Retries

Logging

Recovery

---

## Retry Strategy

AI Failure:

Retry

---

Upload Failure:

Retry

---

Token Expired:

Mark Account Reconnect Required

---

# Logging Architecture

Log:

AI Calls

Uploads

Schedule Checks

Miss Events

Approvals

Failures

---

# Security Architecture

Access Tokens encrypted before storage.

Never expose provider tokens to frontend.

All AI calls server-side only.

All publishing actions server-side only.

Role:

Single user ownership only.

No team permissions in MVP.

---

# Future Architecture Extensions

Designed to support:

* Instagram Carousels
* Facebook Pages
* X/Twitter
* TikTok
* Multiple AI Providers
* Subscription Billing
* Team Workspaces
* Advanced Analytics
* Trend Detection

without requiring major architectural rewrites.
