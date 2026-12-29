import { NextResponse } from "next/server";
import { createMobileUser, findMobileUserByNumber } from "@/lib/sql/user-store";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

// Slows down scripts that try many mobile numbers to find registered users and their names.
const allow = createRateLimiter({ limit: 5, windowMs: 60_000 });

export async function POST(req: Request) {
  if (!allow(clientIp(req.headers))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute and try again." }, { status: 429 });
  }
  const { name, mobile } = await req.json();

  // Enhanced validation
  if (!name || typeof name !== "string" || name.trim().length < 2) {
    return NextResponse.json({ error: "Name must be at least 2 characters." }, { status: 400 });
  }
  
  if (name.trim().length > 50) {
    return NextResponse.json({ error: "Name must be less than 50 characters." }, { status: 400 });
  }
  
  if (!/^[a-zA-Z\s]+$/.test(name.trim())) {
    return NextResponse.json({ error: "Name can only contain letters and spaces." }, { status: 400 });
  }
  
  if (!mobile || !/^\d{10}$/.test(mobile)) {
    return NextResponse.json({ error: "Mobile number must be exactly 10 digits." }, { status: 400 });
  }
  
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return NextResponse.json({ error: "Mobile number must start with 6, 7, 8, or 9." }, { status: 400 });
  }

  try {
    // Check if user already exists
    const existingUser = await findMobileUserByNumber(mobile);
    if (existingUser) {
      return NextResponse.json({ 
        error: "An account with this mobile number already exists. Please login instead." 
      }, { status: 409 });
    }

    // Create new user
    const user = await createMobileUser(name.trim(), mobile);
    
    return NextResponse.json({ 
      success: true, 
      user: { _id: user._id, name: user.name, mobile: user.mobile } 
    });
  } catch (error: any) {
    console.error('Registration error:', error);
    if (error.code === 11000) {
      return NextResponse.json({ 
        error: "An account with this mobile number already exists. Please login instead." 
      }, { status: 409 });
    }
    return NextResponse.json({ error: "Registration failed. Please try again." }, { status: 500 });
  }
} 