import { NextResponse, type NextRequest } from "next/server";
import { BOOK_COOKIE_NAME } from "@/lib/book-session";

export function middleware(request: NextRequest) {
  const existing = request.cookies.get(BOOK_COOKIE_NAME)?.value;
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
    return NextResponse.next();
  }

  const freshId = crypto.randomUUID().replace(/-/g, "");
  const requestHeaders = new Headers(request.headers);
  const prevCookie = requestHeaders.get("cookie");
  requestHeaders.set(
    "cookie",
    prevCookie
      ? `${prevCookie}; ${BOOK_COOKIE_NAME}=${freshId}`
      : `${BOOK_COOKIE_NAME}=${freshId}`,
  );

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.cookies.set(BOOK_COOKIE_NAME, freshId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return response;
}

export const config = {
  matcher: ["/book", "/api/:path*"],
};
