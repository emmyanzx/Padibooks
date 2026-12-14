import { PadiBooksCockpit } from "@/components/PadiBooksCockpit";
import { getPaystackSecret } from "@/lib/paystack";
import { ledgerStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [transactions, customers, metrics] = await Promise.all([
    ledgerStore.listTransactions(),
    ledgerStore.listCustomerProfiles(),
    ledgerStore.getMetrics(),
  ]);
  const paystack = getPaystackSecret();

  return (
    <PadiBooksCockpit
      initialTransactions={transactions}
      initialCustomers={customers}
      initialMetrics={metrics}
      runtimeStatus={{
        hasGemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
        hasPaystack: paystack.mode === "live_test",
      }}
    />
  );
}
