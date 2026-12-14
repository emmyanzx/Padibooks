import { PadiBooksCockpit } from "@/components/PadiBooksCockpit";
import { ledgerStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [transactions, customers, metrics] = await Promise.all([
    ledgerStore.listTransactions(),
    ledgerStore.listCustomerProfiles(),
    ledgerStore.getMetrics(),
  ]);

  return (
    <PadiBooksCockpit
      initialTransactions={transactions}
      initialCustomers={customers}
      initialMetrics={metrics}
    />
  );
}
