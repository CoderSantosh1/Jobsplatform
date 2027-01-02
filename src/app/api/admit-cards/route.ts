import { exactTitlePattern } from "@/lib/duplicate-post";
import { NextResponse } from 'next/server';
import { notifyPostChanged } from "@/lib/indexnow";
import { connectToDatabase } from '@/lib/db';
import AdmitCard from '@/lib/models/AdmitCard';
import { requireAdmin } from '@/lib/admin-guard';

export async function GET() {
  try {
    await connectToDatabase();
    const AdmitCards = await AdmitCard.find().sort({ createdAt: -1 });
    return NextResponse.json({ success: true, data: AdmitCards });
  } catch (error) {
    console.error('Error fetching AdmitCards:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch AdmitCards' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    await connectToDatabase();

    const titlePattern = exactTitlePattern(body.title);
    if (titlePattern && await AdmitCard.exists({ title: titlePattern })) {
      return NextResponse.json({ success: false, error: "A post with this title already exists. Edit the existing post instead." }, { status: 409 });
    }

    const newAdmitCard = new AdmitCard({
      ...body,
      status: 'published',
      createdAt: new Date(),
    });
    await newAdmitCard.save();
    notifyPostChanged("admit-cards", newAdmitCard); // IndexNow (Bing); runs after the response, never fails the save

    return NextResponse.json(
      { success: true, data: newAdmitCard },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating AdmitCard:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create AdmitCard' },
      { status: 500 }
    );
  }
}