# CLAUDE.md — AutoPost AI

## Current Situation

UI is built with Lovable. Pages and components exist with hardcoded dummy data.
No backend exists yet. No real auth, no database, no API routes, no agent.

The job is to replace dummy data with real functionality, one feature at a time.
I will tell you which feature to work on. Do not touch anything outside that scope.

---

## Before Writing Any Code

Read the relevant doc first. Every answer is already written there.

| You need to know... | Read this |
|---------------------|-----------|
| What a feature should do and how | `/docs/FEATURES.md` |
| What a DB table/field looks like | `/docs/DB_SCHEMA.md` |
| What an API route expects/returns | `/docs/API_SPEC.md` |
| Where to put a new file | `/docs/ARCHITECTURE.md` |
| Which library to use | `/docs/TECH_STACK.md` |
| Full product context | `/docs/PRD.md` |

Do not guess field names, route shapes, or behavior. If it should be documented and isn't, ask before proceeding.

---

## How to Work

1. I tell you which feature to implement
2. You read the relevant docs section for that feature
3. You build in this order: DB migration → API route → wire UI to real data → remove dummy data
4. Do not redesign the UI. Components exist — connect them to real data
5. Do not implement anything not explicitly asked for in the current task

---

## Hard Rules

- Never store raw social tokens — always AES-256-GCM encrypt via `lib/encryption.ts`
- Never fetch data with `useEffect + fetch` — use TanStack Query
- Never create a new Prisma client — import the singleton from `src/lib/db.ts`
- Never call social APIs from the client — always go through our own API routes
- Auth session check is required on every protected API route, no exceptions

---

## Current State File

A file called `CURRENT_STATE.md` lives at the project root.

After completing any feature or sub-feature, update it immediately.

Keep it simple:

```markdown
# Current State

Last updated: [date]

## Done
- [feature name] — [one line of what works]

## In Progress
- [feature name] — [what's done, what's left]

## Not Started
- Everything else
```

If `CURRENT_STATE.md` does not exist yet, create it before starting any work.
Always read it at the start of a new session to understand where things stand.