import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { giphyUrl, parseGifs } from "@/lib/giphy";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) {
    console.error("GIPHY_API_KEY is not configured");
    return NextResponse.json({ error: "GIFs are not set up yet." }, { status: 503 });
  }

  const query = new URL(request.url).searchParams.get("q") ?? "";
  try {
    // Cached for an hour, because Giphy limits how many searches a key can make.
    const response = await fetch(giphyUrl(apiKey, query), {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error("Giphy search failed", response.status);
      const error = response.status === 429
        ? "Too many GIF searches right now. Please try again later."
        : "Could not load GIFs. Please try again.";
      return NextResponse.json({ error }, { status: 502 });
    }
    return NextResponse.json({ gifs: parseGifs(await response.json()) });
  } catch (error) {
    console.error("Unable to reach Giphy", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json({ error: "Could not load GIFs. Please try again." }, { status: 502 });
  }
}
