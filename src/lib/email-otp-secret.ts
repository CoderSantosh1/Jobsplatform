// Secret for hashing sign up codes. Server only. EMAIL_OTP_SECRET if set, otherwise the site's existing JWT_SECRET,
// so no new variable is needed. Codes only live 10 minutes, so changing the secret just makes open codes stop working.
export function otpSecret(): string | null {
  return process.env.EMAIL_OTP_SECRET?.trim() || process.env.JWT_SECRET?.trim() || null;
}
