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

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "padibooks.json");
const REDIS_KEY = "padibooks:ledger:v1";

// Survive Next.js dev HMR reloads locally
const globalStore = globalThis as unknown as {
  __padibooksState?: LedgerState;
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

function loadLocalState(): LedgerState {
  if (globalStore.__padibooksState) {
    return globalStore.__padibooksState;
  }

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as LedgerState;
      if (Array.isArray(parsed.transactions)) {
        globalStore.__padibooksState = {
          transactions: parsed.transactions,
          processedWebhookKeys: Array.isArray(parsed.processedWebhookKeys)
            ? parsed.processedWebhookKeys
            : [],
        };
        return globalStore.__padibooksState;
      }
    }
  } catch {
    // Fall back to fresh seeded state if disk is read-only or corrupt
  }

  const fresh: LedgerState = {
    transactions: buildSeedTransactions(),
    processedWebhookKeys: [],
  };
  globalStore.__padibooksState = fresh;
  persistLocalState(fresh);
  return fresh;
}

function persistLocalState(state: LedgerState): void {
  globalStore.__padibooksState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Read-only filesystem in serverless containers
  }
}

async function loadState(): Promise<LedgerState> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const remote = await redis.get<LedgerState>(REDIS_KEY);
      if (remote && Array.isArray(remote.transactions)) {
        const normalized: LedgerState = {
          transactions: remote.transactions,
          processedWebhookKeys: Array.isArray(remote.processedWebhookKeys)
            ? remote.processedWebhookKeys
            : [],
        };
        globalStore.__padibooksState = normalized;
        return normalized;
      }
      const seeded: LedgerState = {
        transactions: buildSeedTransactions(),
        processedWebhookKeys: [],
      };
      await redis.set(REDIS_KEY, seeded);
      globalStore.__padibooksState = seeded;
      return seeded;
    } catch {
      // Gracefully fall back to local/in-memory state if Redis is unreachable
    }
  }
  return loadLocalState();
}

async function saveState(state: LedgerState): Promise<void> {
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(REDIS_KEY, state);
    } catch {
      // Keep in-memory state updated even if transient Redis write fails
    }
  }
  persistLocalState(state);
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

export const ledgerStore = {
  async listTransactions(): Promise<TransactionRecord[]> {
    const state = await loadState();
    return [...state.transactions].sort(
      (a, b) =>
        new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime(),
    );
  },

  async getTransactionByRef(
    reference: string,
  ): Promise<TransactionRecord | null> {
    const state = await loadState();
    return (
      state.transactions.find(
        (tx) => tx.reference.toLowerCase() === reference.trim().toLowerCase(),
      ) ?? null
    );
  },

  async createTransaction(
    record: TransactionRecord,
  ): Promise<TransactionRecord> {
    const state = await loadState();
    state.transactions.unshift(record);
    await saveState(state);
    return record;
  },

  async settleByReference(input: {
    reference: string;
    amountNaira: number;
    signaturePrefix: string;
    idempotencyKey?: string;
    settledAtIso?: string;
  }): Promise<SettlementResult> {
    const state = await loadState();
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

    const nextStatus: TransactionStatus =
      tx.balanceDue === 0 ? "cleared_to_dispatch" : "partial_credit";
    tx.status = nextStatus;
    if (nextStatus === "cleared_to_dispatch") {
      tx.settledAtIso = nowIso;
    }

    state.processedWebhookKeys.push(dedupeKey);
    await saveState(state);
    return { found: true, alreadySettled: false, transaction: tx };
  },

  async listCustomerProfiles(): Promise<CustomerTrustProfile[]> {
    return listAllCustomerProfiles(await this.listTransactions());
  },

  async getMetrics() {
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
    return {
      verifiedRevenue,
      outstandingCredit,
      awaitingSettlementCount,
      clearedCount,
      totalTransactions: txs.length,
    };
  },

  async resetToSeed(): Promise<void> {
    const fresh: LedgerState = {
      transactions: buildSeedTransactions(),
      processedWebhookKeys: [],
    };
    await saveState(fresh);
  },
};
