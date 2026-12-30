// Email code for sign up: codes, hashing, limits, and the server's Google access token request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import jwt from "jsonwebtoken";
import {
  dailyOtpLimit,
  generateOtpCode,
  hashOtp,
  isOtpCodeFormat,
  normalizeEmail,
  otpEmailContent,
  OTP_DEFAULT_DAILY_LIMIT,
  secondsUntilResend,
  utcDay,
} from "../../src/lib/email-otp-rules.ts";
import { identityToolkitError, isAccountAdminConfigured, serviceAccountAssertion } from "../../src/lib/firebase-accounts.ts";

test("codes are six random digits", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const code = generateOtpCode();
    assert.match(code, /^\d{6}$/);
    seen.add(code);
  }
  assert.ok(seen.size > 190, "codes should not repeat often");
});

test("only exactly six digits count as a code", () => {
  assert.equal(isOtpCodeFormat("012345"), true);
  for (const bad of ["12345", "1234567", "12a456", "", " 123456", 123456]) assert.equal(isOtpCodeFormat(bad), false, String(bad));
});

test("hashes depend on email, code and secret, and ignore email case", () => {
  const h = hashOtp("Student@Example.com ", "123456", "s1");
  assert.match(h, /^[a-f0-9]{64}$/);
  assert.equal(h, hashOtp("student@example.com", "123456", "s1"));
  assert.notEqual(h, hashOtp("student@example.com", "123457", "s1"));
  assert.notEqual(h, hashOtp("other@example.com", "123456", "s1"));
  assert.notEqual(h, hashOtp("student@example.com", "123456", "s2"));
  assert.ok(!h.includes("123456"));
});

test("emails are normalized", () => {
  assert.equal(normalizeEmail("  A.B@Gmail.COM "), "a.b@gmail.com");
});

test("daily limit falls back to the default for missing or bad values", () => {
  assert.equal(dailyOtpLimit(undefined), OTP_DEFAULT_DAILY_LIMIT);
  assert.equal(dailyOtpLimit("abc"), OTP_DEFAULT_DAILY_LIMIT);
  assert.equal(dailyOtpLimit("-5"), OTP_DEFAULT_DAILY_LIMIT);
  assert.equal(dailyOtpLimit("100"), 100);
});

test("resend wait and UTC day", () => {
  const now = new Date("2026-12-30T10:00:00Z");
  assert.equal(secondsUntilResend(null, now), 0);
  assert.equal(secondsUntilResend(new Date("2026-12-30T09:59:30Z"), now), 30);
  assert.equal(secondsUntilResend(new Date("2026-12-30T09:58:00Z"), now), 0);
  assert.equal(utcDay(new Date("2026-12-30T23:30:00+05:30")), "2026-12-30");
});

test("the email shows the code and nothing that looks like a link", () => {
  const mail = otpEmailContent("482913");
  assert.match(mail.subject, /482913/);
  assert.match(mail.text, /482913/);
  assert.match(mail.html, /482913/);
  assert.doesNotMatch(mail.html + mail.text, /https?:\/\//);
});

test("the access token request is signed by the service account for Google's token endpoint", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const assertion = serviceAccountAssertion({ clientEmail: "sa@demo.iam.gserviceaccount.com", privateKey }, 1_800_000_000);
  const payload = jwt.verify(assertion, publicKey, { algorithms: ["RS256"], ignoreExpiration: true }) as jwt.JwtPayload;
  assert.equal(payload.iss, "sa@demo.iam.gserviceaccount.com");
  assert.equal(payload.aud, "https://oauth2.googleapis.com/token");
  assert.match(String(payload.scope), /identitytoolkit/);
  assert.equal((payload.exp ?? 0) - (payload.iat ?? 0), 3600);
});

test("account admin needs the service account and project id", () => {
  const keys = ["FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "FIREBASE_PROJECT_ID", "NEXT_PUBLIC_FIREBASE_PROJECT_ID"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    for (const k of keys) delete process.env[k];
    assert.equal(isAccountAdminConfigured(), false);
    process.env.FIREBASE_CLIENT_EMAIL = "sa@demo.iam.gserviceaccount.com";
    process.env.FIREBASE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----";
    assert.equal(isAccountAdminConfigured(), false);
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo";
    assert.equal(isAccountAdminConfigured(), true);
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("Firebase error codes are read from Identity Toolkit errors", () => {
  assert.equal(identityToolkitError({ error: { message: "EMAIL_EXISTS" } }), "EMAIL_EXISTS");
  assert.equal(identityToolkitError({ error: { message: "WEAK_PASSWORD : Password should be at least 6 characters" } }), "WEAK_PASSWORD");
  assert.equal(identityToolkitError(null), null);
  assert.equal(identityToolkitError({}), null);
});
