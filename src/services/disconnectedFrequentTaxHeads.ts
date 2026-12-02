import type {DemoLifecycle,DemoLocalAllocation} from './disconnectedDemoRepository';
import {rankFrequentTaxHeads,type FrequentTaxHead} from './paymentFrequentCategories';

export type DisconnectedHeadHistoryRecord={
  status:DemoLifecycle;
  createdAt:string;
  allocations:readonly Pick<DemoLocalAllocation,'headId'|'economicCode'>[];
};

/** Adapt only the shared repository's exact completed head identities for the
 * existing recommendation rule. No category, head, or outcome is inferred. */
export function rankDisconnectedFrequentTaxHeads(
  transactions:readonly DisconnectedHeadHistoryRecord[],
  catalogue:ReadonlyMap<number,string>,
  limit=5,
):FrequentTaxHead[]{
  return rankFrequentTaxHeads(transactions.map(transaction=>({
    state:transaction.status==='COMPLETED'?'SIMULATED':transaction.status,
    createdAt:transaction.createdAt,
    allocations:transaction.allocations.map(({headId,economicCode})=>({headId,economicCode})),
  })),catalogue,limit);
}
