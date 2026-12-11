# Wapas - Project Rules

## What We Are Building
Wapas is an all-in-one commerce platform for small online sellers in Pakistan.

Core problem: Almost all orders are Cash on Delivery. Many parcels return because of fake orders, wrong addresses, or customers not available. Sellers lose money on shipping both ways.

Main value: "Other tools confirm the order. We make sure the cash comes back."

## Architecture
- One central platform (source of truth for products, orders, customers, inventory)
- Two order sources: WhatsApp and Website (optional)
- WhatsApp is the main control channel. Admin can message the bot and it performs actions via tool calling (MCP) 
Like he can control he business through mere whatsapp (we will implement the evolution api) he can ask for analytics,inventory etc and later will add the supply chain too 
- Optional modules: Website (storefront on subdomain) and Supply Chain
- Social media posting is lowest priority

## Tech Stack
- Monorepo (Turborepo + npm workspaces)
- Latest Next.js (App Router)
- Neon PostgreSQL
- Prisma
- Fake authentication for now (real auth later)

## Development Principles
- Quality over speed. Build proper working features.
- Do not assume. If something is unclear, ask before implementing.
- Keep the shared database schema clean and well-structured.
- Prefer clear, maintainable code over quick hacks.
- All modules must share the same products, orders, and inventory.
- WhatsApp bot will control the system through tool calling later. Design data models with this in mind.

## Current Phase
Foundation + WhatsApp / Evolution API (no AI yet).
- Monorepo setup
- Next.js dashboard app
- Neon + Prisma (including WhatsAppInstance, ChatSession, Message)
- Fake auth (simple hardcoded or session-based login)
- Evolution API Docker stack (`services/evolution`), webhook, send/receive, dashboard WhatsApp page
- Still no AI agent / MCP tool calling, no storefront deployment yet.