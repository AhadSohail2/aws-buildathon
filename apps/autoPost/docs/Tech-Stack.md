# TECH_STACK.md

# AutoPost AI - Technology Stack

## Overview

This document defines the complete technology stack, infrastructure, third-party services, development tools, deployment architecture, AI providers, background job system, storage strategy, and engineering standards for AutoPost AI.

The goal is:

* Fast development
* Production-ready architecture
* Easy deployment
* Low operational overhead
* Scalability for future growth

The application will follow a modern full-stack TypeScript architecture using Next.js as the primary framework.

---

# Core Philosophy

## Requirements

The stack must provide:

* Excellent developer experience
* Rapid feature development
* Strong TypeScript support
* Easy deployment
* Serverless compatibility
* Reliable background jobs
* AI integration support
* OAuth integration support

---

# Frontend

## Framework

### Next.js

Version:

Latest Stable Version

Use:

* App Router
* Server Components
* Server Actions
* Route Handlers

Reason:

* Full-stack framework
* Excellent DX
* Easy deployment
* Built-in API layer
* Great TypeScript support

---

## Language

### TypeScript

Strict Mode Enabled

Reason:

* Type safety
* Better maintainability
* Better AI-assisted coding

---

## Styling

### Tailwind CSS

Latest Stable Version

Reason:

* Fast UI development
* Consistent design system
* Easy customization

---

## Component Library

### shadcn/ui

Use for:

* Dialogs
* Forms
* Tables
* Inputs
* Sheets
* Dropdowns
* Command menus

Reason:

* Modern UI
* Full ownership of code
* Excellent customization

---

## Icons

### Lucide React

Reason:

* Lightweight
* Consistent design
* Tree-shakeable

---

## Forms

### React Hook Form

Use with:

### Zod

Reason:

* Excellent performance
* Type-safe validation

---

## Data Fetching

### TanStack Query

Use for:

* Dashboard data
* Account data
* Generated posts
* Plans
* Analytics

Benefits:

* Caching
* Background refetching
* Optimistic updates

---

## Animations

### Framer Motion

Use for:

* Onboarding animations
* AI analysis screens
* Page transitions
* Loading states

---

# Authentication

## Authentication Provider

### Better Auth

Latest Stable Version

Features:

* Email Authentication
* Session Management
* Email Verification
* Password Reset
* OAuth Ready

Reason:

* Modern
* Type-safe
* Excellent Next.js support

---

# Backend

## Framework

Next.js Route Handlers

Reason:

* Single codebase
* Easier deployment
* Faster development

---

## Runtime

### Node.js

Latest LTS Version

---

# Database

## Primary Database

### Neon PostgreSQL

Reason:

* Serverless Postgres
* Branching
* Production ready
* Prisma compatible

---

## ORM

### Prisma

Latest Stable Version

Use:

* Database schema
* Type-safe queries
* Migrations

---

# File Storage

## Storage Provider

### AWS S3

Store:

* Brand logos
* Generated images
* Uploaded images
* User profile images

Reason:

* Cheap
* Reliable
* Scalable

---

# AI Layer

## Text Generation

### OpenAI GPT-4o-mini

Primary Model

Used For:

* Brand analysis
* Content generation
* Caption generation
* Hashtag generation
* CTA generation
* Content planning
* AI editing
* Feedback processing

Reason:

* Fast
* Cost effective
* High quality

---

## Image Generation

### DALL·E 3

Used For:

* Post image generation
* Brand-based image generation

Store:

* Image URL
* Prompt
* Style
* Provider

---

## Future AI Abstraction

Create provider abstraction layer.

Example:

```typescript
interface AIProvider {
  generateText()
  generateImage()
}
```

Future providers:

* Claude
* Gemini
* OpenRouter
* Together AI

No database changes required.

---

# Background Jobs

## Job System

### Trigger.dev

Latest Stable Version

Reason:

* Native Next.js support
* Durable workflows
* Retries
* Scheduling
* Cron jobs
* Long-running tasks

---

## Background Jobs

### Job 1

Schedule Monitoring Job

Purpose:

Check posting schedules.

Runs:

Every few minutes.

---

### Job 2

Miss Detection Job

Purpose:

Detect missed posts.

---

### Job 3

Content Generation Job

Purpose:

Generate replacement content.

---

### Job 4

Image Generation Job

Purpose:

Generate images.

---

### Job 5

Notification Job

Purpose:

Send emails.

---

### Job 6

Approval Timeout Job

Purpose:

Wait 2 hours.

Auto publish if needed.

---

### Job 7

Brand Analysis Job

Purpose:

Analyze connected accounts.

Runs:

* Initial onboarding
* Manual refresh
* Every 10 days

---

### Job 8

Metrics Sync Job

Purpose:

Refresh dashboard metrics.

---

# Email Service

## Provider

### Resend

Reason:

* Excellent DX
* React Email support
* Reliable delivery

---

## Email Types

Verification Email

Password Reset

Miss Detected

Draft Generated

Post Uploaded

Upload Failed

Approval Required

Account Reconnect Needed

---

# Social Media Integrations

## LinkedIn

MVP Platform

Capabilities:

* Read posts
* Analyze posts
* Publish posts

Store:

* OAuth tokens
* Profile info

---

## Instagram Business

Phase 2

Capabilities:

* Read posts
* Analyze posts
* Publish posts

---

# API Communication

## Validation

### Zod

Every endpoint validates:

* Body
* Query params
* Response shape

---

# State Management

## Local State

React State

---

## Server State

TanStack Query

---

# Logging

## Logger

### Pino

Reason:

* Fast
* Structured logging

---

## Log Types

Auth Logs

AI Logs

Generation Logs

Upload Logs

Error Logs

Job Logs

---

# Monitoring

## Error Tracking

### Sentry

Track:

* Frontend errors
* Backend errors
* Job failures
* API failures

---

# Analytics

## Product Analytics

### PostHog

Track:

* Onboarding completion
* Account connection
* AI generation usage
* Approval actions
* Plan generation

Reason:

Understand product usage.

---

# Rate Limiting

## Library

### Upstash Redis

Use For:

* API rate limiting
* Abuse prevention

---

# Caching

## Provider

### Upstash Redis

Cache:

* Dashboard metrics
* AI analysis results
* Generated plans

Benefits:

* Reduced OpenAI calls
* Faster response times

---

# Search

## MVP

PostgreSQL Search

Reason:

Simple and sufficient.

---

## Future

Full-text search enhancements.

---

# Image Processing

## Library

### Sharp

Use For:

* Image optimization
* Compression
* Resizing

---

# Date Handling

## Library

### date-fns

Use For:

* Scheduling
* Timezone calculations
* Approval windows

---

# Environment Variables

## Database

DATABASE_URL

DIRECT_URL

---

## OpenAI

OPENAI_API_KEY

---

## AWS

AWS_ACCESS_KEY_ID

AWS_SECRET_ACCESS_KEY

AWS_REGION

AWS_BUCKET_NAME

---

## Better Auth

BETTER_AUTH_SECRET

BETTER_AUTH_URL

---

## Resend

RESEND_API_KEY

---

## Trigger.dev

TRIGGER_SECRET_KEY

---

## Redis

UPSTASH_REDIS_REST_URL

UPSTASH_REDIS_REST_TOKEN

---

## LinkedIn

LINKEDIN_CLIENT_ID

LINKEDIN_CLIENT_SECRET

---

## Instagram (Phase 2)

META_APP_ID

META_APP_SECRET

---

# Deployment

## Frontend + Backend

### Vercel

Reason:

* Best Next.js support
* Fast deployments
* Preview environments

---

## Database

### Neon

Hosted PostgreSQL

---

## Storage

### AWS S3

---

## Background Jobs

### Trigger.dev Cloud

---

# Project Structure

```text
src/
│
├── app/
│   ├── (auth)/
│   ├── onboarding/
│   ├── dashboard/
│   ├── ai-studio/
│   ├── plans/
│   ├── posts/
│   ├── brand/
│   ├── settings/
│   └── api/
│
├── components/
│
├── features/
│   ├── auth/
│   ├── onboarding/
│   ├── dashboard/
│   ├── posts/
│   ├── plans/
│   ├── ai/
│   ├── brand/
│   └── settings/
│
├── lib/
│   ├── db/
│   ├── auth/
│   ├── ai/
│   ├── email/
│   ├── linkedin/
│   ├── storage/
│   └── utils/
│
├── jobs/
│
├── actions/
│
├── hooks/
│
├── types/
│
└── constants/
```

---

# Engineering Rules

## TypeScript

Strict mode enabled.

No any types.

---

## Validation

Every input validated with Zod.

---

## Database

Never access database directly from UI.

Always use server actions or route handlers.

---

## AI Calls

All AI calls centralized.

Never call OpenAI directly from components.

---

## Security

Access tokens encrypted before storage.

Never expose secrets to client.

---

# Future Upgrade Paths

The architecture should support future addition of:

* Instagram Carousels
* Facebook Pages
* X/Twitter
* TikTok
* Multiple AI Providers
* Team Workspaces
* Subscription Plans
* Advanced Analytics
* Competitor Analysis

without major database redesign.
