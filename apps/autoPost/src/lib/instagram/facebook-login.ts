import { GRAPH_BASE } from "./graph";

/**
 * Server-side steps of "Instagram API with Facebook Login for Business"
 * (Meta's "Unified Login"), for both token types a Login Configuration can
 * issue: a User access token or a Business Integration System User (BISU)
 * access token.
 *
 * Logging rule: Meta's error bodies, ids, token *types*, scopes and lengths
 * are logged; app secrets, codes and access tokens never are.
 */

const TAG = "[Instagram Login]";

export interface MetaError {
  status: number;
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  error_user_title?: string;
  error_user_msg?: string;
  fbtrace_id?: string;
  raw?: string;
}

async function readMetaError(res: Response): Promise<MetaError> {
  const text = await res.text();
  try {
    const e = (JSON.parse(text) as { error?: Omit<MetaError, "status"> }).error ?? {};
    return {
      status: res.status,
      message: e.message,
      type: e.type,
      code: e.code,
      error_subcode: e.error_subcode,
      error_user_title: e.error_user_title,
      error_user_msg: e.error_user_msg,
      fbtrace_id: e.fbtrace_id,
    };
  } catch {
    return { status: res.status, raw: text.slice(0, 500) };
  }
}

function log(step: string, details: Record<string, unknown>): void {
  console.log(`${TAG} ${step}`, JSON.stringify(details));
}

function logError(step: string, details: Record<string, unknown>): void {
  console.error(`${TAG} ${step} FAILED`, JSON.stringify(details));
}

export interface AppCredentials {
  appId: string;
  appSecret: string;
}

/** App access token, used only server-side for /debug_token. */
function appAccessToken({ appId, appSecret }: AppCredentials): string {
  return `${appId}|${appSecret}`;
}

/**
 * Checks that the app id and app secret belong together by asking Meta for
 * an app token. Used only to explain a failed code exchange.
 */
export async function verifyAppCredentials(creds: AppCredentials): Promise<boolean> {
  const res = await fetch(
    `${GRAPH_BASE}/oauth/access_token?` +
      new URLSearchParams({
        client_id: creds.appId,
        client_secret: creds.appSecret,
        grant_type: "client_credentials",
      })
  );
  if (res.ok) return true;
  logError("app id/secret check", { client_id: creds.appId, meta: await readMetaError(res) });
  return false;
}

/**
 * Exchange the authorization code for an access token.
 *
 * Meta's Facebook Login for Business page shows this call without
 * redirect_uri, while the manual-flow page says redirect_uri is required and
 * must equal the one used in the login dialog. Try the documented manual-flow
 * form first, then the FLfB form; log Meta's response to each.
 */
export async function exchangeCode(
  creds: AppCredentials,
  code: string,
  redirectUri: string
): Promise<{ accessToken: string; expiresIn?: number } | { error: MetaError }> {
  const attempts: Array<{ label: string; withRedirect: boolean }> = [
    { label: "with redirect_uri", withRedirect: true },
    { label: "without redirect_uri", withRedirect: false },
  ];

  let lastError: MetaError = { status: 0, message: "not attempted" };
  for (const attempt of attempts) {
    const params = new URLSearchParams({
      client_id: creds.appId,
      client_secret: creds.appSecret,
      code,
    });
    if (attempt.withRedirect) params.set("redirect_uri", redirectUri);

    const res = await fetch(`${GRAPH_BASE}/oauth/access_token?${params}`);
    if (res.ok) {
      const data = (await res.json()) as {
        access_token?: string;
        token_type?: string;
        expires_in?: number;
      };
      if (data.access_token) {
        log("code exchange OK", {
          attempt: attempt.label,
          token_type: data.token_type ?? null,
          expires_in: data.expires_in ?? null,
        });
        return { accessToken: data.access_token, expiresIn: data.expires_in };
      }
      lastError = { status: res.status, message: "response had no access_token" };
    } else {
      lastError = await readMetaError(res);
    }
    logError("code exchange", {
      attempt: attempt.label,
      client_id: creds.appId,
      redirect_uri: attempt.withRedirect ? redirectUri : "(omitted)",
      code_length: code.length,
      meta: lastError,
    });
  }
  return { error: lastError };
}

export interface GranularScope {
  scope: string;
  target_ids?: string[];
}

export interface TokenInfo {
  /** "USER", "SYSTEM_USER", "PAGE", ... as reported by /debug_token. */
  type?: string;
  app_id?: string;
  is_valid?: boolean;
  /** Unix seconds; 0 means the token does not expire. */
  expires_at?: number;
  user_id?: string;
  scopes?: string[];
  granular_scopes?: GranularScope[];
}

/** Describe a token via /debug_token (logs its type and scopes, never the token). */
export async function inspectToken(
  creds: AppCredentials,
  token: string
): Promise<TokenInfo | null> {
  const res = await fetch(
    `${GRAPH_BASE}/debug_token?` +
      new URLSearchParams({ input_token: token, access_token: appAccessToken(creds) })
  );
  if (!res.ok) {
    logError("debug_token", { meta: await readMetaError(res) });
    return null;
  }
  const { data } = (await res.json()) as { data?: TokenInfo };
  if (!data) return null;
  log("token info", {
    type: data.type ?? null,
    app_id: data.app_id ?? null,
    app_id_matches: data.app_id === creds.appId,
    is_valid: data.is_valid ?? null,
    expires_at: data.expires_at ?? null,
    scopes: data.scopes ?? [],
    granular_scopes: data.granular_scopes ?? [],
  });
  return data;
}

/**
 * Swap a short-lived *user* token for a long-lived one (~60 days). Not used
 * for system-user tokens, which do not expire by default.
 */
export async function exchangeForLongLivedUserToken(
  creds: AppCredentials,
  token: string
): Promise<string | null> {
  const res = await fetch(
    `${GRAPH_BASE}/oauth/access_token?` +
      new URLSearchParams({
        grant_type: "fb_exchange_token",
        client_id: creds.appId,
        client_secret: creds.appSecret,
        fb_exchange_token: token,
      })
  );
  if (!res.ok) {
    logError("long-lived user token exchange", { meta: await readMetaError(res) });
    return null;
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  log("long-lived user token exchange OK", { expires_in: data.expires_in ?? null });
  return data.access_token ?? null;
}

export interface InstagramTarget {
  igUserId: string;
  username: string | null;
  profilePictureUrl: string | null;
  pageId: string | null;
  /** Token to store and use for Instagram Graph calls. */
  accessToken: string;
  tokenSource: "page" | "login_token";
}

interface PageWithIg {
  id: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: {
    id: string;
    username?: string;
    profile_picture_url?: string;
  };
}

const PAGE_FIELDS =
  "id,name,access_token,instagram_business_account{id,username,profile_picture_url}";

function targetFromPage(page: PageWithIg, loginToken: string): InstagramTarget | null {
  const ig = page.instagram_business_account;
  if (!ig) return null;
  return {
    igUserId: ig.id,
    username: ig.username ?? null,
    profilePictureUrl: ig.profile_picture_url ?? null,
    pageId: page.id,
    accessToken: page.access_token ?? loginToken,
    tokenSource: page.access_token ? "page" : "login_token",
  };
}

function idsForScopes(info: TokenInfo | null, scopes: string[]): string[] {
  const ids = new Set<string>();
  for (const g of info?.granular_scopes ?? []) {
    if (scopes.includes(g.scope)) for (const id of g.target_ids ?? []) ids.add(id);
  }
  return [...ids];
}

interface AssignedIgAccount {
  id: string;
  username?: string;
  profile_picture_url?: string;
}

/**
 * Instagram accounts the client shared with the app in the Unified Login
 * dialog. Documented for business integration system user tokens ("Instagram
 * API with Unified Login"): each id is the Instagram account id used for
 * /{id}/media and /{id}/media_publish, with this same token.
 */
async function fetchAssignedInstagramAccounts(
  loginToken: string
): Promise<AssignedIgAccount[]> {
  // profile_picture_url is a nice-to-have; retry without it if Meta rejects it.
  for (const fields of ["id,username,profile_picture_url", "id,username"]) {
    const res = await fetch(
      `${GRAPH_BASE}/me/assigned_instagram_accounts?` +
        new URLSearchParams({ fields, limit: "100", access_token: loginToken })
    );
    if (res.ok) {
      const { data = [] } = (await res.json()) as { data?: AssignedIgAccount[] };
      log("/me/assigned_instagram_accounts", {
        fields,
        accounts: data.map((a) => ({ id: a.id, username: a.username ?? null })),
      });
      return data;
    }
    logError("/me/assigned_instagram_accounts", { fields, meta: await readMetaError(res) });
  }
  return [];
}

/**
 * Find the Instagram business account the person granted, and a token that can
 * act on it. Tries, in order:
 *  1. /me/assigned_instagram_accounts (Unified Login, system-user token),
 *  2. /me/accounts -> Page -> instagram_business_account (user tokens),
 *  3. Pages listed in the token's granular scopes,
 *  4. Instagram accounts listed in the token's granular scopes.
 */
export async function findInstagramTarget(
  loginToken: string,
  info: TokenInfo | null
): Promise<InstagramTarget | null> {
  // 1. Accounts shared in the Unified Login dialog. If several were shared,
  // the first is used (all are logged above).
  const assigned = await fetchAssignedInstagramAccounts(loginToken);
  if (assigned.length > 0) {
    const ig = assigned[0];
    return {
      igUserId: ig.id,
      username: ig.username ?? null,
      profilePictureUrl: ig.profile_picture_url ?? null,
      pageId: null,
      accessToken: loginToken,
      tokenSource: "login_token",
    };
  }

  // 2. /me/accounts
  const accountsRes = await fetch(
    `${GRAPH_BASE}/me/accounts?` +
      new URLSearchParams({ fields: PAGE_FIELDS, limit: "100", access_token: loginToken })
  );
  if (accountsRes.ok) {
    const { data: pages = [] } = (await accountsRes.json()) as { data?: PageWithIg[] };
    log("/me/accounts", {
      pages: pages.map((p) => ({
        id: p.id,
        name: p.name ?? null,
        has_page_token: Boolean(p.access_token),
        ig_id: p.instagram_business_account?.id ?? null,
      })),
    });
    for (const page of pages) {
      const target = targetFromPage(page, loginToken);
      if (target) return target;
    }
  } else {
    logError("/me/accounts", { meta: await readMetaError(accountsRes) });
  }

  // 3. Pages granted to the token (granular scopes)
  const pageIds = idsForScopes(info, [
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_posts",
    "pages_manage_metadata",
  ]);
  for (const pageId of pageIds) {
    const res = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(pageId)}?` +
        new URLSearchParams({ fields: PAGE_FIELDS, access_token: loginToken })
    );
    if (!res.ok) {
      logError("page lookup", { page_id: pageId, meta: await readMetaError(res) });
      continue;
    }
    const page = (await res.json()) as PageWithIg;
    log("page lookup", {
      page_id: page.id,
      name: page.name ?? null,
      has_page_token: Boolean(page.access_token),
      ig_id: page.instagram_business_account?.id ?? null,
    });
    const target = targetFromPage(page, loginToken);
    if (target) return target;
  }

  // 4. Instagram accounts granted to the token (granular scopes)
  const igIds = idsForScopes(info, ["instagram_basic", "instagram_content_publish"]);
  for (const igId of igIds) {
    const res = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(igId)}?` +
        new URLSearchParams({
          fields: "id,username,profile_picture_url",
          access_token: loginToken,
        })
    );
    if (!res.ok) {
      logError("instagram account lookup", { ig_id: igId, meta: await readMetaError(res) });
      continue;
    }
    const ig = (await res.json()) as { id: string; username?: string; profile_picture_url?: string };
    log("instagram account lookup", { ig_id: ig.id, username: ig.username ?? null });
    return {
      igUserId: ig.id,
      username: ig.username ?? null,
      profilePictureUrl: ig.profile_picture_url ?? null,
      pageId: null,
      accessToken: loginToken,
      tokenSource: "login_token",
    };
  }

  logError("find Instagram business account", {
    pages_in_scopes: pageIds,
    instagram_accounts_in_scopes: igIds,
  });
  return null;
}
