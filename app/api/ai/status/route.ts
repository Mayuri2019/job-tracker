import { NextResponse } from "next/server";
import { aiConfigured, aiModel, aiProvider } from "@/lib/ai";

export async function GET() {
  return NextResponse.json({ configured: aiConfigured(), provider: aiProvider(), model: aiModel() });
}
