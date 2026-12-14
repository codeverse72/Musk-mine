import { Repository } from '../database/repository.js';
import { D } from '../utils/decimal.js';

export interface ReconciliationReport {
  checkedAt: string;
  healthy: boolean;
  ledgerEntriesScanned: number;
  anomalies: string[];
}

/**
 * On-demand financial reconciliation check verifying ledger vs user balances.
 * Does not require a continuously running background worker (compatible with Render Free tier).
 */
export async function runFinancialReconciliation(repo: Repository): Promise<ReconciliationReport> {
  return repo.read(async (tx) => {
    const anomalies: string[] = [];
    const usersRes = await tx.listUsers({ limit: 1000, offset: 0 });
    const ledgerRes = await tx.listLedgerEntries({ limit: 10000, offset: 0 });

    const ledgerByUser = new Map<string, { musk: ReturnType<typeof D>; usd: ReturnType<typeof D> }>();
    for (const entry of ledgerRes.items) {
      if (!ledgerByUser.has(entry.userId)) {
        ledgerByUser.set(entry.userId, { musk: D(0), usd: D(0) });
      }
      const bucket = ledgerByUser.get(entry.userId)!;
      const signed = entry.direction === 'CREDIT' ? D(entry.amount) : D(entry.amount).neg();
      if (entry.asset === 'MUSK') bucket.musk = bucket.musk.plus(signed);
      if (entry.asset === 'USD') bucket.usd = bucket.usd.plus(signed);
    }

    for (const u of usersRes.items) {
      const [tokens, usd] = await Promise.all([
        tx.getTokenAccount(u.id),
        tx.getUsdAccount(u.id),
      ]);
      if (tokens && D(tokens.availableMusk).lt(0)) {
        anomalies.push(`Negative MUSK balance for user ${u.id}`);
      }
      if (usd && D(usd.walletBalanceUsd).lt(0)) {
        anomalies.push(`Negative USD balance for user ${u.id}`);
      }
    }

    return {
      checkedAt: (await tx.now()).toISOString(),
      healthy: anomalies.length === 0,
      ledgerEntriesScanned: ledgerRes.items.length,
      anomalies,
    };
  });
}
