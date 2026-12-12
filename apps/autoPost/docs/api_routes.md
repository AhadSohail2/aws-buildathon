# API_SPEC.md

# AutoPost AI - API Specification

## Overview

This document defines all API endpoints required for AutoPost AI.

Architecture Style:

```text
REST API
```

Implementation:

```text
Next.js Route Handlers
```

Base URL:

```text
/api
```

Authentication:

```text
Better Auth Session
```

All authenticated routes require a valid session.

---

# Response Format

## Success Response

```json
{
  "success": true,
  "data": {}
}
```

---

## Error Response

```json
{
  "success": false,
  "message": "Something went wrong"
}
```

---

# AUTH APIs

---

## Register User

### POST

```text
/api/auth/register
```

### Request

```json
{
  "name": "Wasif",
  "email": "wasif@gmail.com",
  "password": "password123"
}
```

### Response

```json
{
  "success": true,
  "message": "Verification email sent"
}
```

---

## Login

### POST

```text
/api/auth/login
```

### Request

```json
{
  "email": "wasif@gmail.com",
  "password": "password123"
}
```

### Response

```json
{
  "success": true
}
```

---

## Logout

### POST

```text
/api/auth/logout
```

---

## Forgot Password

### POST

```text
/api/auth/forgot-password
```

### Request

```json
{
  "email": "wasif@gmail.com"
}
```

---

## Reset Password

### POST

```text
/api/auth/reset-password
```

### Request

```json
{
  "token": "...",
  "password": "newpassword"
}
```

---

## Verify Email

### POST

```text
/api/auth/verify-email
```

### Request

```json
{
  "token": "..."
}
```

---

# ONBOARDING APIs

---

## Create Brand Profile

### POST

```text
/api/onboarding/brand
```

### Request

```json
{
  "brandName": "Wasif AI",
  "brandDescription": "AI content creator",
  "niche": "Technology",
  "globalTone": "Educational",
  "primaryColor": "#000000",
  "secondaryColor": "#ffffff",
  "visualStyle": "Modern"
}
```

### Response

```json
{
  "success": true,
  "data": {
    "brandId": "uuid"
  }
}
```

---

## Update Brand Profile

### PATCH

```text
/api/onboarding/brand
```

---

## Upload Brand Logo

### POST

```text
/api/onboarding/logo
```

### Request

Multipart Form Data

```text
file
```

---

## Start Existing Account Analysis

### POST

```text
/api/onboarding/analyze
```

### Request

```json
{
  "platform": "LINKEDIN",
  "profileUrl": "https://linkedin.com/in/..."
}
```

### Response

```json
{
  "success": true,
  "jobId": "..."
}
```

---

## Get Analysis Result

### GET

```text
/api/onboarding/analyze/:jobId
```

---

# ACCOUNT CONNECTION APIs

---

## Connect LinkedIn

### GET

```text
/api/accounts/linkedin/connect
```

Returns OAuth URL.

---

## LinkedIn Callback

### GET

```text
/api/accounts/linkedin/callback
```

Handles OAuth response.

---

## Get Connected Accounts

### GET

```text
/api/accounts
```

### Response

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "platform": "LINKEDIN",
      "username": "wasif"
    }
  ]
}
```

---

## Disconnect Account

### DELETE

```text
/api/accounts/:id
```

---

## Refresh Account Analysis

### POST

```text
/api/accounts/:id/refresh-analysis
```

Triggers AI reanalysis.

---

# BRAND INTELLIGENCE APIs

---

## Get Brand Profile

### GET

```text
/api/brand
```

Returns:

* Global Brand Profile
* Platform Analysis

---

## Update Brand Profile

### PATCH

```text
/api/brand
```

---

## Update Platform Analysis

### PATCH

```text
/api/brand/platform/:accountId
```

Allows manual overrides.

---

# SCHEDULE APIs

---

## Get Schedules

### GET

```text
/api/schedules
```

---

## Create Schedule

### POST

```text
/api/schedules
```

### Request

```json
{
  "accountId": "uuid",
  "dayOfWeek": 1,
  "scheduledTime": "09:00",
  "timezone": "Asia/Karachi"
}
```

---

## Update Schedule

### PATCH

```text
/api/schedules/:id
```

---

## Delete Schedule

### DELETE

```text
/api/schedules/:id
```

---

# ACCOUNT SETTINGS APIs

---

## Get Account Settings

### GET

```text
/api/account-settings/:accountId
```

---

## Update Approval Mode

### PATCH

```text
/api/account-settings/:accountId
```

### Request

```json
{
  "approvalMode": "NOTIFY_AND_WAIT"
}
```

---

# DASHBOARD APIs

---

## Get Dashboard Data

### GET

```text
/api/dashboard
```

### Response

```json
{
  "success": true,
  "data": {
    "currentStreak": 15,
    "connectedAccounts": 2,
    "pendingApprovals": 3,
    "lastPostAt": "...",
    "nextScheduledPost": "..."
  }
}
```

---

## Get Recent Activity

### GET

```text
/api/dashboard/activity
```

---

## Get Upcoming Plan

### GET

```text
/api/dashboard/upcoming-plan
```

---

# CONTENT PLAN APIs

---

## Generate Plan

### POST

```text
/api/plans/generate
```

### Request

```json
{
  "accountId": "uuid",
  "days": 30
}
```

### Response

```json
{
  "success": true,
  "planId": "uuid"
}
```

---

## Get Plans

### GET

```text
/api/plans
```

---

## Get Plan Details

### GET

```text
/api/plans/:id
```

---

## Update Plan Item

### PATCH

```text
/api/plans/items/:id
```

### Request

```json
{
  "topic": "React Server Actions",
  "goal": "Educational"
}
```

---

## Delete Plan Item

### DELETE

```text
/api/plans/items/:id
```

---

## Create Manual Plan Item

### POST

```text
/api/plans/items
```

---

# AI STUDIO APIs

---

## Generate Post

### POST

```text
/api/ai-studio/generate
```

### Request

```json
{
  "accountId": "uuid",
  "prompt": "Create a LinkedIn post about React Server Actions"
}
```

### Response

```json
{
  "success": true,
  "postId": "uuid"
}
```

---

## Regenerate Caption

### POST

```text
/api/ai-studio/:postId/regenerate-caption
```

---

## Regenerate Image

### POST

```text
/api/ai-studio/:postId/regenerate-image
```

---

## AI Assisted Edit

### POST

```text
/api/ai-studio/:postId/edit
```

### Request

```json
{
  "instruction": "Make it more professional"
}
```

---

## Publish Post

### POST

```text
/api/posts/:id/publish
```

---

## Save Draft

### POST

```text
/api/posts/:id/save-draft
```

---

# RECENT POSTS APIs

---

## Get Posts

### GET

```text
/api/posts
```

### Query Params

```text
status=
platform=
page=
limit=
```

Example:

```text
/api/posts?status=DRAFT
```

---

## Get Single Post

### GET

```text
/api/posts/:id
```

---

## Update Post

### PATCH

```text
/api/posts/:id
```

### Request

```json
{
  "caption": "...",
  "hashtags": ["react", "nextjs"]
}
```

---

## Duplicate Post

### POST

```text
/api/posts/:id/duplicate
```

---

## Delete Post

### DELETE

```text
/api/posts/:id
```

---

## Approve Post

### POST

```text
/api/posts/:id/approve
```

---

## Reject Post

### POST

```text
/api/posts/:id/reject
```

---

# FEEDBACK APIs

---

## Submit Feedback

### POST

```text
/api/posts/:id/feedback
```

### Request

```json
{
  "feedbackType": "TOO_GENERIC",
  "comment": "Need more technical depth"
}
```

---

## Get Feedback

### GET

```text
/api/posts/:id/feedback
```

---

# GENERATION HISTORY APIs

---

## Get Generation History

### GET

```text
/api/history
```

---

## Get Single Generation

### GET

```text
/api/history/:id
```

---

# NOTIFICATION APIs

---

## Get Notifications

### GET

```text
/api/notifications
```

---

## Mark As Read

### PATCH

```text
/api/notifications/:id/read
```

---

## Mark All Read

### PATCH

```text
/api/notifications/read-all
```

---

# SETTINGS APIs

---

## Get User Settings

### GET

```text
/api/settings
```

---

## Update Profile

### PATCH

```text
/api/settings/profile
```

---

## Change Password

### PATCH

```text
/api/settings/password
```

### Request

```json
{
  "currentPassword": "...",
  "newPassword": "..."
}
```

---

## Change Email

### PATCH

```text
/api/settings/email
```

---

## Delete Account

### DELETE

```text
/api/settings/account
```

Requires:

* Password confirmation
* Email verification

---

# INTERNAL SYSTEM APIs

These endpoints are not user-facing.

Used by Trigger.dev jobs.

---

## Schedule Check

### POST

```text
/api/internal/schedule-check
```

Checks missed posts.

---

## Generate Missed Post

### POST

```text
/api/internal/generate-post
```

Creates content after miss event.

---

## Publish Approved Post

### POST

```text
/api/internal/publish-post
```

---

## Sync Platform Metrics

### POST

```text
/api/internal/sync-metrics
```

---

## Refresh Brand Analysis

### POST

```text
/api/internal/refresh-analysis
```

---

## Send Notifications

### POST

```text
/api/internal/send-notification
```

---

# Webhook APIs

---

## LinkedIn Webhook

### POST

```text
/api/webhooks/linkedin
```

Future support for sync events.

---

## Instagram Webhook (Phase 2)

### POST

```text
/api/webhooks/instagram
```

---

# Permissions Matrix

## Authenticated User

Can:

* Manage own brand
* Manage own plans
* Manage own posts
* Manage own accounts

Cannot:

* Access another user's data

---

## Internal Jobs

Can:

* Generate content
* Publish content
* Sync metrics
* Refresh analysis

Must use internal authentication.

---

# API Design Rules

Every endpoint must:

* Validate with Zod
* Return typed responses
* Use Prisma transactions when needed
* Log failures
* Send structured errors

---

# Future APIs

Reserved for:

```text
Billing
Teams
Facebook
Twitter/X
TikTok
Advanced Analytics
Competitor Tracking
Trend Detection
```

No existing endpoint should require breaking changes.
