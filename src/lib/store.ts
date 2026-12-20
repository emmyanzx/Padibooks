import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Redis } from "@upstash/redis";
import { buildSeedTransactions } from "@/lib/seed-data";
import { listAllCustomerProfiles } from "@/lib/risk-engine";
import type {
  CustomerTrustProfile,
  TransactionRecord,
  TransactionStatus,
} from "@/lib/schemas";

interface LedgerState {
  transactions: TransactionRecord[];
  processedWebhookKeys: string[];
}

interface LocalMultiStore {
  books: Record<string, LedgerState>;
  refIndex: Record<string, string>;
}

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "padibooks-books.json");
const DEFAULT_BOOK_KEY = "default";
const REDIS_BOOK_PREFIX = "padibooks:v2:book:";
const REDIS_REF_PREFIX = "padibooks:v2:ref:";

const globalStore = globalThis as unknown as {
  __padibooksMulti?: LocalMultiStore;
  __padibooksRedis?: Redis | null;
};

export function isRedisConfigured(): boolean {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
  )?.trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN
  )?.trim();
  return Boolean(url && token);
}

function getRedisClient(): Redis | null {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return null;
  }
  if (globalStore.__padibooksRedis !== undefined) {
    return globalStore.__padibooksRedis;
  }
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
  )?.trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN
  )?.trim();

  if (url && token) {
    globalStore.__padibooksRedis = new Redis({ url, token });
    return globalStore.__padibooksRedis;
  }
  globalStore.__padibooksRedis = null;
  return null;
}

function getLocalStore(): LocalMultiStore {
  if (globalStore.__padibooksMulti) {
    return globalStore.__padibooksMulti;
  }

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalMultiStore>;
      if (parsed && typeof parsed.books === "object" && parsed.books !== null) {
        globalStore.__padibooksMulti = {
          books: parsed.books,
          refIndex:
            typeof parsed.refIndex === "object" && parsed.refIndex !== null
              ? parsed.refIndex
              : {},
        };
        return globalStore.__padibooksMulti;
      }
    }
  } catch {
    // Fall back to fresh in-memory store
  }

  globalStore.__padibooksMulti = { books: {}, refIndex: {} };
  return globalStore.__padibooksMulti;
}

function persistLocalStore(store: LocalMultiStore): void {
  globalStore.__padibooksMulti = store;
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // Read-only filesystem in serverless containers
  }
}

function normalizeState(raw: Partial<LedgerState> | null | undefined): LedgerState | null {
  if (!raw || !Array.isArray(raw.transactions)) return null;
  return {
    transactions: raw.transactions,
    processedWebhookKeys: Array.isArray(raw.processedWebhookKeys)
      ? raw.processedWebhookKeys
      : [],
  };
}

async function indexReferences(bookKey: string, transactions: TransactionRecord[]): Promise<void> {
  const local = getLocalStore();
  for (const tx of transactions) {
    local.refIndex[tx.reference.toLowerCase()] = bookKey;
  }
  const redis = getRedisClient();
  if (redis) {
    await Promise.all(
      transactions.map((tx) =>
        redis
          .set(`${REDIS_REF_PREFIX}${tx.reference.toLowerCase()}`, bookKey)
          .catch(() => null),
      ),
    );
  }
}

async function loadBookState(bookKey: string, seedIfEmpty: boolean): Promise<LedgerState> {
  const redis = getRedisClient();
  const local = getLocalStore();

  if (redis) {
    try {
      const remote = normalizeState(
        await redis.get<LedgerState>(`${REDIS_BOOK_PREFIX}${bookKey}`),
      );
      if (remote) {
        local.books[bookKey] = remote;
        return remote;
      }
    } catch {
      // Fall through to local/fresh state
    }
  }

  const existingLocal = normalizeState(local.books[bookKey]);
  if (existingLocal) {
    return existingLocal;
  }

  const fresh: LedgerState = {
    transactions: seedIfEmpty ? buildSeedTransactions() : [],
    processedWebhookKeys: [],
  };
  await saveBookState(bookKey, fresh);
  return fresh;
}

async function saveBookState(bookKey: string, state: LedgerState): Promise<void> {
  const local = getLocalStore();
  local.books[bookKey] = state;
  for (const tx of state.transactions) {
    local.refIndex[tx.reference.toLowerCase()] = bookKey;
  }

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(`${REDIS_BOOK_PREFIX}${bookKey}`, state);
      await indexReferences(bookKey, state.transactions);
    } catch {
      // Keep local state updated even if Redis write fails
    }
  }
  persistLocalStore(local);
}

async function resolveBookKeyByReference(reference: string): Promise<string | null> {
  const norm = reference.trim().toLowerCase();
  const local = getLocalStore();
  if (local.refIndex[norm]) {
    return local.refIndex[norm];
  }

  const redis = getRedisClient();
  if (redis) {
    try {
      const found = await redis.get<string>(`${REDIS_REF_PREFIX}${norm}`);
      if (found) {
        local.refIndex[norm] = found;
        return found;
      }
    } catch {
      // ignore
    }
  }

  // Fallback scan across loaded books (and default seeded book)
  await loadBookState(DEFAULT_BOOK_KEY, true);
  for (const [key, state] of Object.entries(local.books)) {
    if (state.transactions.some((tx) => tx.reference.toLowerCase() === norm)) {
      local.refIndex[norm] = key;
      return key;
    }
  }
  return null;
}

export function generateReference(customerName: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const initials = customerName
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, "X");
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `PB-${datePart}-${initials}${rand}`;
}

export interface SettlementResult {
  found: boolean;
  alreadySettled: boolean;
  transaction: TransactionRecord | null;
}

export interface LedgerMetrics {
  verifiedRevenue: number;
  outstandingCredit: number;
  awaitingSettlementCount: number;
  clearedCount: number;
  totalTransactions: number;
  debtorCount: number;
  oldestUnpaidDays: number;
}

export function getBookStore(
  bookKey: string,
  options: { seedIfEmpty?: boolean } = {},
) {
  const seedIfEmpty = options.seedIfEmpty ?? bookKey.startsWith("sample:");

  return {
    bookKey,

    async listTransactions(): Promise<TransactionRecord[]> {
      const state = await loadBookState(bookKey, seedIfEmpty);
      return [...state.transactions].sort(
        (a, b) =>
          new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime(),
      );
    },

    async getTransactionByRef(
      reference: string,
    ): Promise<TransactionRecord | null> {
      const state = await loadBookState(bookKey, seedIfEmpty);
      return (
        state.transactions.find(
          (tx) => tx.reference.toLowerCase() === reference.trim().toLowerCase(),
        ) ?? null
      );
    },

    async createTransaction(
      record: TransactionRecord,
    ): Promise<TransactionRecord> {
      const state = await loadBookState(bookKey, seedIfEmpty);
      state.transactions.unshift(record);
      await saveBookState(bookKey, state);
      return record;
    },

    async settleByReference(input: {
      reference: string;
      amountNaira: number;
      signaturePrefix: string;
      idempotencyKey?: string;
      settledAtIso?: string;
    }): Promise<SettlementResult> {
      const state = await loadBookState(bookKey, seedIfEmpty);
      const tx = state.transactions.find(
        (item) =>
          item.reference.toLowerCase() === input.reference.trim().toLowerCase(),
      );
      if (!tx) {
        return { found: false, alreadySettled: false, transaction: null };
      }

      const dedupeKey =
        input.idempotencyKey ?? `${tx.reference}:${input.amountNaira}`;
      if (
        tx.status === "cleared_to_dispatch" ||
        state.processedWebhookKeys.includes(dedupeKey)
      ) {
        return { found: true, alreadySettled: true, transaction: tx };
      }

      const nowIso = input.settledAtIso ?? new Date().toISOString();
      const addedPayment = Math.max(0, Math.round(input.amountNaira));
      tx.amountPaidVerified = Math.min(
        tx.totalAmount,
        tx.amountPaidVerified + addedPayment,
      );
      tx.amountClaimedUnverified = Math.max(
        0,
        tx.amountClaimedUnverified - addedPayment,
      );
      tx.balanceDue = Math.max(0, tx.totalAmount - tx.amountPaidVerified);
      tx.webhookVerifiedAtIso = nowIso;
      tx.webhookSignaturePrefix = input.signaturePrefix;
      tx.settlementChannel = "paystack_verified";

      const nextStatus: TransactionStatus =
        tx.balanceDue === 0 ? "cleared_to_dispatch" : "partial_credit";
      tx.status = nextStatus;
      if (nextStatus === "cleared_to_dispatch") {
        tx.settledAtIso = nowIso;
      }

      state.processedWebhookKeys.push(dedupeKey);
      await saveBookState(bookKey, state);
      return { found: true, alreadySettled: false, transaction: tx };
    },

    async recordManualPayment(input: {
      reference: string;
      amountNaira: number;
      method: "cash" | "bank_transfer";
    }): Promise<SettlementResult> {
      const state = await loadBookState(bookKey, seedIfEmpty);
      const tx = state.transactions.find(
        (item) =>
          item.reference.toLowerCase() === input.reference.trim().toLowerCase(),
      );
      if (!tx) {
        return { found: false, alreadySettled: false, transaction: null };
      }
      if (tx.balanceDue <= 0) {
        return { found: true, alreadySettled: true, transaction: tx };
      }

      const nowIso = new Date().toISOString();
      const added = Math.max(0, Math.round(input.amountNaira));
      tx.amountPaidVerified = Math.min(
        tx.totalAmount,
        tx.amountPaidVerified + added,
      );
      tx.amountClaimedUnverified = Math.max(
        0,
        tx.amountClaimedUnverified - added,
      );
      tx.balanceDue = Math.max(0, tx.totalAmount - tx.amountPaidVerified);
      tx.settlementChannel =
        tx.settlementChannel === "paystack_verified"
          ? "paystack_verified"
          : "merchant_manual";

      const nextStatus: TransactionStatus =
        tx.balanceDue === 0 ? "cleared_to_dispatch" : "partial_credit";
      tx.status = nextStatus;
      if (nextStatus === "cleared_to_dispatch") {
        tx.settledAtIso = nowIso;
      }

      await saveBookState(bookKey, state);
      return { found: true, alreadySettled: false, transaction: tx };
    },

    async listCustomerProfiles(): Promise<CustomerTrustProfile[]> {
      return listAllCustomerProfiles(await this.listTransactions());
    },

    async getMetrics(): Promise<LedgerMetrics> {
      const txs = await this.listTransactions();
      const verifiedRevenue = txs.reduce(
        (sum, tx) => sum + tx.amountPaidVerified,
        0,
      );
      const outstandingCredit = txs.reduce((sum, tx) => sum + tx.balanceDue, 0);
      const awaitingSettlementCount = txs.filter(
        (tx) => tx.status === "awaiting_settlement",
      ).length;
      const clearedCount = txs.filter(
        (tx) => tx.status === "cleared_to_dispatch",
      ).length;
      const unpaid = txs.filter((tx) => tx.balanceDue > 0);
      const debtorNames = new Set(
        unpaid.map((tx) => tx.customerName.trim().toLowerCase()),
      );
      const nowMs = Date.now();
      const oldestUnpaidDays = unpaid.reduce((maxDays, tx) => {
        const ageDays = Math.max(
          tx.daysLate,
          Math.floor((nowMs - new Date(tx.createdAtIso).getTime()) / 86_400_000),
        );
        return Math.max(maxDays, ageDays);
      }, 0);

      return {
        verifiedRevenue,
        outstandingCredit,
        awaitingSettlementCount,
        clearedCount,
        totalTransactions: txs.length,
        debtorCount: debtorNames.size,
        oldestUnpaidDays,
      };
    },

    async resetToSeed(): Promise<void> {
      const fresh: LedgerState = {
        transactions: seedIfEmpty ? buildSeedTransactions() : [],
        processedWebhookKeys: [],
      };
      await saveBookState(bookKey, fresh);
    },
  };
}

export async function findTransactionGlobally(
  reference: string,
): Promise<TransactionRecord | null> {
  const key = await resolveBookKeyByReference(reference);
  if (!key) return null;
  const store = getBookStore(key, {
    seedIfEmpty: key === DEFAULT_BOOK_KEY || key.startsWith("sample:"),
  });
  return store.getTransactionByRef(reference);
}

export async function settleTransactionGlobally(input: {
  reference: string;
  amountNaira: number;
  signaturePrefix: string;
  idempotencyKey?: string;
  settledAtIso?: string;
}): Promise<SettlementResult> {
  const key = await resolveBookKeyByReference(input.reference);
  if (!key) {
    return { found: false, alreadySettled: false, transaction: null };
  }
  const store = getBookStore(key, {
    seedIfEmpty: key === DEFAULT_BOOK_KEY || key.startsWith("sample:"),
  });
  return store.settleByReference(input);
}

// Backwards-compatible default store used by existing unit tests
export const ledgerStore = getBookStore(DEFAULT_BOOK_KEY, { seedIfEmpty: true });
