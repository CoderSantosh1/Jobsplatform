import { NextResponse } from "next/server";
import { findMobileUserByNumber } from "@/lib/sql/user-store";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

// Slows down scripts that try many mobile numbers to find registered users and their names.
const allow = createRateLimiter({ limit: 10, windowMs: 60_000 });

export async function POST(req: Request) {
  if (!allow(clientIp(req.headers))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute and try again." }, { status: 429 });
  }
  const { mobile } = await req.json();

  // Validation
  if (!mobile || !/^\d{10}$/.test(mobile)) {
    return NextResponse.json({ error: "Mobile number must be 10 digits." }, { status: 400 });
  }

  try {
    // Find user by mobile number
    const user = await findMobileUserByNumber(mobile);
    if (!user) {
      return NextResponse.json({ 
        error: "No account found with this mobile number. Please register first." 
      }, { status: 404 });
    }

    return NextResponse.json({ 
      success: true, 
      user: { _id: user._id, name: user.name, mobile: user.mobile } 
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 });
  }
} 