import type { NextRequest } from "next/server";
import { getGoPage } from "@/lib/go-docs";

export async function GET(request: NextRequest) {
  const rawPath = request.nextUrl.searchParams.get("path") ?? "";
  if (!rawPath) {
    return Response.json({ error: "Missing path query parameter" }, { status: 400 });
  }

  const page = await getGoPage(rawPath);
  if (!page) {
    return Response.json(
      { error: "Go documentation page not found", path: rawPath },
      { status: 404 },
    );
  }

  return Response.json(page);
}
