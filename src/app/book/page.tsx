import { cookies } from "next/headers";
import { BookWorkspace } from "@/components/BookWorkspace";
import {
  BOOK_COOKIE_NAME,
  buildBookKey,
  createBookId,
  parseBookMode,
  sanitizeBookId,
} from "@/lib/book-session";
import { getBookStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  const mode = parseBookMode(params.mode);
  const cookieStore = await cookies();
  const bookId =
    sanitizeBookId(cookieStore.get(BOOK_COOKIE_NAME)?.value) ?? createBookId();
  const bookKey = buildBookKey(bookId, mode);
  const store = getBookStore(bookKey, { seedIfEmpty: mode === "sample" });

  const [transactions, customers, metrics] = await Promise.all([
    store.listTransactions(),
    store.listCustomerProfiles(),
    store.getMetrics(),
  ]);

  return (
    <BookWorkspace
      mode={mode}
      initialTransactions={transactions}
      initialCustomers={customers}
      initialMetrics={metrics}
    />
  );
}
