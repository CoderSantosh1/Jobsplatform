// Creates Firebase email/password accounts from the server, for the signup that first proves the email with a code.
// Server only: never import this from a client component. Uses the Identity Toolkit REST API with an access token
// from the same service account as push notifications (FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY). jsonwebtoken is
// used instead of firebase-admin/auth for the same reason as in firebase-token.ts.
import jwt from "jsonwebtoken";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/identitytoolkit";

type ServiceAccount = { clientEmail: string; privateKey: string };

function serviceAccount(): ServiceAccount | null {
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim()
    .replace(/^"|"$/g, "")
    .replace(/\\n/g, "\n"); // Vercel stores the PEM on one line with literal "\n" sequences.
  return clientEmail && privateKey ? { clientEmail, privateKey } : null;
}

function projectId(): string | null {
  return process.env.FIREBASE_PROJECT_ID?.trim() || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || null;
}

export function isAccountAdminConfigured(): boolean {
  return serviceAccount() !== null && projectId() !== null;
}

/** The signed request for a one-hour Google access token (OAuth 2.0 JWT bearer grant). Exported for tests. */
export function serviceAccountAssertion(account: ServiceAccount, nowSeconds: number): string {
  return jwt.sign(
    { scope: SCOPES, iat: nowSeconds, exp: nowSeconds + 3600 },
    account.privateKey,
    { algorithm: "RS256", issuer: account.clientEmail, audience: TOKEN_URL },
  );
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
  const account = serviceAccount();
  if (!account) throw new Error("Firebase service account is not configured (FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: serviceAccountAssertion(account, Math.floor(Date.now() / 1000)),
    }),
  });
  const data = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!res.ok || !data?.access_token) throw new Error(`Could not get a Google access token (${res.status})`);
  // Renew a minute early so a token never expires in the middle of a request.
  cachedToken = { value: data.access_token, expiresAt: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000 };
  return data.access_token;
}

/** Firebase's error code from an Identity Toolkit error body, e.g. "EMAIL_EXISTS". Exported for tests. */
export function identityToolkitError(body: unknown): string | null {
  const message = (body as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof message === "string" ? message.split(":")[0].trim() : null;
}

async function callIdentityToolkit(path: string, payload: unknown): Promise<{ ok: boolean; status: number; body: unknown }> {
  const id = projectId();
  if (!id) throw new Error("Firebase project id is not configured");
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(id)}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
}

/** True if any Firebase account (Google, password or other) already uses this email. */
export async function firebaseAccountExists(email: string): Promise<boolean> {
  const res = await callIdentityToolkit("accounts:lookup", { email: [email] });
  if (!res.ok) throw new Error(`Firebase account lookup failed (${res.status} ${identityToolkitError(res.body) ?? ""})`);
  const users = (res.body as { users?: unknown[] } | null)?.users;
  return Array.isArray(users) && users.length > 0;
}

export type CreateAccountResult = { ok: true; uid: string } | { ok: false; reason: "exists" };

/** Creates an email/password account whose email is already proven, so it is saved as verified. */
export async function createVerifiedPasswordAccount(
  email: string,
  password: string,
  displayName: string,
): Promise<CreateAccountResult> {
  const res = await callIdentityToolkit("accounts", { email, password, displayName, emailVerified: true });
  if (res.ok) {
    const uid = (res.body as { localId?: unknown } | null)?.localId;
    if (typeof uid !== "string" || !uid) throw new Error("Firebase did not return the new account id");
    return { ok: true, uid };
  }
  if (identityToolkitError(res.body) === "EMAIL_EXISTS") return { ok: false, reason: "exists" };
  throw new Error(`Firebase account creation failed (${res.status} ${identityToolkitError(res.body) ?? ""})`);
}
