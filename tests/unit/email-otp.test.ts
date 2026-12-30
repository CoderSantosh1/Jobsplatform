// Email OTP login: codes, hashing, limits and the custom token the browser signs in with.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import jwt from "jsonwebtoken";
import {
  dailyOtpLimit,
  emailOtpUid,
  generateOtpCode,
  hashOtp,
  isOtpCodeFormat,
  normalizeEmail,
  otpEmailContent,
  OTP_DEFAULT_DAILY_LIMIT,
  secondsUntilResend,
  utcDay,
} from "../../src/lib/email-otp-rules.ts";
import { createFirebaseCustomToken, isCustomTokenConfigured } from "../../src/lib/firebase-custom-token.ts";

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

test("emails are normalized and give one stable uid", () => {
  assert.equal(normalizeEmail("  A.B@Gmail.COM "), "a.b@gmail.com");
  assert.equal(emailOtpUid("A@x.com"), emailOtpUid("a@x.com "));
  assert.notEqual(emailOtpUid("a@x.com"), emailOtpUid("b@x.com"));
  assert.ok(emailOtpUid("a@x.com").length <= 128);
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

test("custom tokens are signed by the service account for the Identity Toolkit", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const saved = { email: process.env.FIREBASE_CLIENT_EMAIL, key: process.env.FIREBASE_PRIVATE_KEY };
  try {
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    assert.equal(isCustomTokenConfigured(), false);
    assert.throws(() => createFirebaseCustomToken("uid-1", {}));

    process.env.FIREBASE_CLIENT_EMAIL = "sa@demo.iam.gserviceaccount.com";
    process.env.FIREBASE_PRIVATE_KEY = privateKey.replace(/\n/g, "\\n"); // how Vercel stores it
    assert.equal(isCustomTokenConfigured(), true);
    const token = createFirebaseCustomToken("uid-1", { srn_email: "a@x.com" });
    const payload = jwt.verify(token, publicKey, { algorithms: ["RS256"] }) as jwt.JwtPayload;
    assert.equal(payload.iss, "sa@demo.iam.gserviceaccount.com");
    assert.equal(payload.sub, "sa@demo.iam.gserviceaccount.com");
    assert.equal(payload.aud, "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit");
    assert.equal(payload.uid, "uid-1");
    assert.deepEqual(payload.claims, { srn_email: "a@x.com" });
    assert.equal((payload.exp ?? 0) - (payload.iat ?? 0), 3600);
    assert.throws(() => createFirebaseCustomToken("x".repeat(129), {}));
  } finally {
    if (saved.email === undefined) delete process.env.FIREBASE_CLIENT_EMAIL;
    else process.env.FIREBASE_CLIENT_EMAIL = saved.email;
    if (saved.key === undefined) delete process.env.FIREBASE_PRIVATE_KEY;
    else process.env.FIREBASE_PRIVATE_KEY = saved.key;
  }
});
