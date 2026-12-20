import type { NextRequest, NextResponse } from "next/server";

export const BOOK_COOKIE_NAME = "pb_book_id";
export type BookMode = "personal" | "sample";

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

export function parseBookMode(raw?: string | null): BookMode {
  return raw === "sample" ? "sample" : "personal";
}

export function sanitizeBookId(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return SAFE_ID_PATTERN.test(trimmed) ? trimmed : null;
}

export function createBookId(): string {
  return globalThis.crypto.randomUUID().replace(/-/g, "");
}

export function buildBookKey(bookId: string, mode: BookMode): string {
  return mode === "sample" ? `sample:${bookId}` : `book:${bookId}`;
}

export function resolveRequestBook(
  request: NextRequest,
  explicitMode?: string | null,
): { bookId: string; mode: BookMode; bookKey: string; isNewCookie: boolean } {
  const existing = sanitizeBookId(request.cookies.get(BOOK_COOKIE_NAME)?.value);
  const bookId = existing ?? createBookId();
  const modeParam =
    explicitMode ??
    request.nextUrl.searchParams.get("mode") ??
    request.headers.get("x-padibooks-mode");
  const mode = parseBookMode(modeParam);
  return {
    bookId,
    mode,
    bookKey: buildBookKey(bookId, mode),
    isNewCookie: !existing,
  };
}

export function attachBookCookie(
  response: NextResponse,
  bookId: string,
): NextResponse {
  response.cookies.set(BOOK_COOKIE_NAME, bookId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return response;
}
