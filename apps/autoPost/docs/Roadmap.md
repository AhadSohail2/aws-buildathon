# ROADMAP.md

# AutoPost AI - Development Roadmap

## Purpose

This roadmap defines the exact development order of AutoPost AI.

The goal is to:

* Avoid overengineering
* Build the core value first
* Validate the product quickly
* Ship working software early
* Add complexity gradually

The roadmap is intentionally divided into phases.

Each phase should result in a deployable application.

---

# Development Philosophy

The biggest mistake would be trying to build:

* LinkedIn
* Instagram
* AI Studio
* Planner
* Learning Engine
* Analytics
* Full Automation

all at once.

Instead:

```text
Build
→ Validate
→ Improve
→ Expand
```

---

# Phase 1

# Foundation + LinkedIn MVP

## Goal

Build the smallest usable version of AutoPost AI.

By the end of Phase 1:

A user should be able to:

* Create account
* Complete onboarding
* Connect LinkedIn
* View Dashboard
* View Brand Intelligence
* Generate posts manually
* Manage generated posts
* Publish posts to LinkedIn
* Configure schedules

NO automation yet.

NO Instagram yet.

NO planner yet.

---

# Phase 1 Features

---

## Authentication

### Implement

* Signup
* Login
* Logout
* Email Verification
* Forgot Password
* Reset Password

---

## Database Setup

### Implement

All core tables:

* users
* brand_profiles
* connected_accounts
* account_brand_analyses
* generated_posts
* account_schedules
* account_settings

Do not create future tables later.

Create schema now.

---

## Onboarding

### Step 1

Brand Information

Fields:

* Brand Name
* Description
* Niche
* Tone
* Colors
* Visual Style

---

### Step 2

Social Presence Question

Options:

* Existing Content
* New Creator

---

### Step 3

Brand Analysis

If account exists:

Analyze posts.

If not:

Use manual style selections.

---

## LinkedIn OAuth

### Implement

* Connect Account
* Store Tokens
* Disconnect Account
* Reconnect Flow

---

## Brand Intelligence Center

### Implement

View:

* Brand Profile
* AI Analysis

Edit:

* Colors
* Style
* Tone
* Description

Refresh Analysis Button

---

## Dashboard

### Implement

Cards:

* Connected Accounts
* Current Streak
* Last Post
* Next Scheduled Post
* AI Generated Posts
* Pending Approvals

---

## Recent Posts Page

### Implement

Filters:

* Draft
* Generated
* Approved
* Rejected
* Uploaded

Actions:

* Edit
* Delete
* Publish

---

## AI Studio

### Implement

Generate Content

Generate Image

Edit Content

Publish To LinkedIn

Save Draft

---

## Post Editor

### Implement

Edit:

* Caption
* Description
* Hashtags
* CTA

AI Editing:

Example:

```text
Make this more professional
```

---

## Settings

### Implement

Profile

Brand Settings

Password Change

Email Change

Delete Account

---

# Phase 1 Success Criteria

A user can:

```text
Signup
↓
Complete onboarding
↓
Connect LinkedIn
↓
Generate content
↓
Edit content
↓
Publish content
```

Successfully.

---

# Phase 2

# Automation Engine

## Goal

Deliver the core promise:

Never miss a post again.

---

# Phase 2 Features

---

## Schedule Management

Implement:

* Posting Days
* Posting Time
* Timezone

Per account.

---

## Trigger.dev Setup

Configure:

* Jobs
* Scheduling
* Retries

---

## Miss Detection Engine

Implement:

```text
Check Schedule
↓
Check LinkedIn
↓
Detect Miss
```

---

## Miss Event System

Create:

```text
miss_events
```

workflow.

---

## Content Generation Pipeline

Implement:

Context Builder

Prompt Builder

Generation Service

Image Generation Service

---

## Approval Modes

Implement:

### Auto Upload

---

### Notify & Wait

2-hour timeout.

---

### Draft Only

---

## Email System

Implement:

Resend

Templates:

* Draft Created
* Approval Required
* Upload Success
* Upload Failure

---

## Notifications

Create notification tracking.

---

## Upload Engine

Automatically publish approved posts.

---

# Phase 2 Success Criteria

User can:

```text
Schedule Monday 9AM
↓
Miss Monday 9AM
↓
AI Generates Post
↓
Approval Workflow
↓
Post Published
```

without manual intervention.

---

# Phase 3

# Content Planner

## Goal

Move from reactive generation to proactive planning.

---

# Features

---

## Plan Generator

Input:

* Platform
* Duration

Output:

* Content Calendar

---

## Plan Management

Edit

Delete

Add

Reorder

---

## Plan Status Tracking

Statuses:

* Pending
* Generated
* Posted
* Skipped

---

## Dashboard Integration

Upcoming Content section.

---

## Generation Integration

Miss Detection Engine should prioritize:

```text
Today's Plan Item
```

before generating content.

---

# Phase 3 Success Criteria

User can:

```text
Generate 30-Day Plan
↓
Edit Plan
↓
Miss Scheduled Post
↓
AI Uses Today's Plan
```

---

# Phase 4

# Learning Engine

## Goal

Make AI outputs improve over time.

---

# Features

---

## Feedback Collection

Store:

* Wrong Tone
* Wrong Topic
* Bad Image
* Too Generic
* Not My Brand

---

## Edit Tracking

Track:

Original

Edited

Final Version

---

## AI Memories

Implement:

```text
ai_memories
```

system.

---

## Context Injection

Use memories during generation.

Example:

```text
User prefers:
Next.js
```

Influence future outputs.

---

## Learning Dashboard

Display:

* Learned Topics
* Learned Tone
* Learned Preferences

---

# Phase 4 Success Criteria

Generated content becomes noticeably more personalized.

---

# Phase 5

# Instagram Integration

## Goal

Expand beyond LinkedIn.

---

# Features

---

## Instagram OAuth

Connect Instagram Business.

---

## Instagram Analysis

Analyze:

* Captions
* Visual Style
* Colors

---

## Instagram Publishing

Generate:

* Caption
* Hashtags
* Image

Publish automatically.

---

## Brand Intelligence Extension

Separate Instagram behavior.

Separate LinkedIn behavior.

---

## Dashboard Updates

Add Instagram metrics.

---

# Phase 5 Success Criteria

Everything available for LinkedIn also works for Instagram.

---

# Phase 6

# Analytics & Optimization

## Goal

Provide visibility and insights.

---

# Features

---

## Metrics Sync

Track:

* Total Posts
* AI Posts
* Manual Posts
* Streak

---

## Content Performance

Track:

* Likes
* Comments
* Engagement

(where APIs allow)

---

## Trend Analysis

Future feature.

---

## Content Recommendations

Future feature.

---

# Phase 6 Success Criteria

User understands:

* What is working
* What is not working

---

# Technical Milestones

## Milestone 1

Database Complete

Prisma Schema Complete

All Tables Created

---

## Milestone 2

Authentication Complete

---

## Milestone 3

LinkedIn Integration Complete

---

## Milestone 4

AI Studio Complete

---

## Milestone 5

Automation Engine Complete

---

## Milestone 6

Planner Complete

---

## Milestone 7

Learning Engine Complete

---

## Milestone 8

Instagram Complete

---

# MVP Definition

The MVP is considered complete when:

* LinkedIn Connected
* Schedules Work
* Miss Detection Works
* AI Generates Posts
* Approval Modes Work
* Auto Publishing Works
* Dashboard Works
* Recent Posts Works
* Brand Intelligence Works

At that point the product delivers its primary promise.

---

# Future Possibilities (Post-MVP)

Potential future expansions:

* Facebook Pages
* X/Twitter
* TikTok
* Multi-Image Instagram Carousels
* Team Accounts
* Subscription Billing
* Competitor Analysis
* Trend Detection
* AI Agent Workflows
* Multi-Brand Workspaces
* Advanced Analytics
* Multi-Provider AI Routing

These should only be considered after MVP validation.
