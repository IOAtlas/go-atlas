import type { NextRequest } from "next/server";
import { queryGoEntries } from "@/lib/go-docs";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const pageValue = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const limitValue = Number.parseInt(searchParams.get("limit") ?? "80", 10);

  const result = await queryGoEntries({
    q: searchParams.get("q") ?? undefined,
    type: searchParams.get("type") ?? undefined,
    kind: searchParams.get("kind") ?? undefined,
    page: Number.isFinite(pageValue) ? pageValue : 1,
    limit: Number.isFinite(limitValue) ? limitValue : 80,
  });

  return Response.json(result);
}
