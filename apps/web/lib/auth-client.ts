"use client";

import { createAuthClient } from "better-auth/react";

/** Browser client for sign-in/up forms. Same-origin, so no baseURL needed. */
export const authClient = createAuthClient();
