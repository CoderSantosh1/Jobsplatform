import { NextResponse } from "next/server";
import { verifyAdminAuthorization } from "@/lib/admin-auth";
import { listAdmins, studentCounts } from "@/lib/sql/user-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Who can use the admin panel, plus a count of site (student) accounts. Admin only and read-only.
 * Login checks ADMIN_EMAIL / ADMIN_PASSWORD, so that account is the one that can sign in;
 * records in the "admins" table are listed for reference only. Passwords are never returned.
 */
export async function GET(request: Request) {
  const auth = verifyAdminAuthorization(request.headers.get("authorization"));
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  try {
    // Students are in two places: Google / email accounts (`auth_users`) and the older mobile accounts (`mobile_users`).
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [stored, counts] = await Promise.all([listAdmins(), studentCounts(since)]);
    const { email: emailTotal, emailRecent, mobile: mobileTotal, mobileRecent } = counts;
    return NextResponse.json({
      success: true,
      data: {
        loginAdmin: { email: process.env.ADMIN_EMAIL ?? "", source: "Environment (ADMIN_EMAIL)", you: true },
        currentEmail: auth.email,
        stored: stored.map((a) => ({
          id: String(a._id),
          email: a.email,
          name: a.name,
          role: a.role,
          createdAt: a.createdAt ?? null,
          canLogIn: a.email.toLowerCase() === (process.env.ADMIN_EMAIL ?? "").toLowerCase(),
        })),
        siteUsers: { total: emailTotal + mobileTotal, email: emailTotal, mobile: mobileTotal, last30Days: emailRecent + mobileRecent },
      },
    });
  } catch (error) {
    console.error("admin users failed", error);
    return NextResponse.json({ success: false, error: "Could not load admin users." }, { status: 500 });
  }
}
