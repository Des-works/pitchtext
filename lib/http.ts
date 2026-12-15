// Small helpers shared by the API routes. CORS is open because the Merry Shipmas
// tester and judges call these endpoints from other origins.

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// cacheSeconds > 0 lets Vercel's CDN answer repeat requests, so polling pages don't each hit the database.
export function json(data: unknown, status = 200, cacheSeconds = 0): Response {
  const cache = cacheSeconds > 0 ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 2}` : "no-store";
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": cache, ...CORS },
  });
}

export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS });
}
