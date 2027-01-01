// The admin edits a job's requirements as text, one point per line. They used to be split at commas, which broke points
// such as "2,954 posts: 2,060 Civil Police" into pieces on every save.

export function requirementsToText(value: string[] | string | null | undefined): string {
  return Array.isArray(value) ? value.join("\n") : (value ?? "");
}

export function requirementsFromText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
