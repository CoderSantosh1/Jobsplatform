// Firebase custom tokens for the email OTP login. Server only: never import this from a client component.
// Signed with the same service account as push notifications (FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY), in the
// format Firebase documents for third-party JWT libraries. jsonwebtoken is used instead of firebase-admin/auth for
// the same reason as in firebase-token.ts.
import jwt from "jsonwebtoken";

const AUDIENCE = "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";

function serviceAccount(): { clientEmail: string; privateKey: string } | null {
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim()
    .replace(/^"|"$/g, "")
    .replace(/\\n/g, "\n"); // Vercel stores the PEM on one line with literal "\n" sequences.
  return clientEmail && privateKey ? { clientEmail, privateKey } : null;
}

export function isCustomTokenConfigured(): boolean {
  return serviceAccount() !== null;
}

/**
 * A one-hour token the browser exchanges for a normal Firebase session with signInWithCustomToken.
 * `claims` end up in that session's ID tokens, where only this server could have put them.
 */
export function createFirebaseCustomToken(uid: string, claims: Record<string, string>): string {
  const account = serviceAccount();
  if (!account) throw new Error("Firebase service account is not configured (FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)");
  if (!uid || uid.length > 128) throw new Error("Invalid uid for a custom token");
  return jwt.sign({ uid, claims }, account.privateKey, {
    algorithm: "RS256",
    issuer: account.clientEmail,
    subject: account.clientEmail,
    audience: AUDIENCE,
    expiresIn: 3600,
  });
}
