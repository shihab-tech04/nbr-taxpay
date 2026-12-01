import type {ChallanReceipt,Language} from '../types/tax';
import type {TransactionParty} from '../components/ui/TaxPayTransactionGrid';
import {maskTransactionPassport} from './transactionTableSummary';
/** Presentation only: do not infer a recipient from the payer. */
export function receiptParties(receipt:ChallanReceipt,language:Language):TransactionParty[]{
  if(receipt.travelDetails?.passengers.length)return receipt.travelDetails.passengers.map(p=>({name:p.name,secondary:maskTransactionPassport(p.passportMasked,language)}));
  if(receipt.giftDetails)return [{name:receipt.giftDetails.donor.name,tin:receipt.giftDetails.donor.tin}];
  if(receipt.allocationItems?.length){
    const parties=new Map<string,TransactionParty>();
    for(const a of receipt.allocationItems){
      const key=a.taxpayerTin||a.taxpayerName;
      if(!parties.has(key))parties.set(key,{name:a.taxpayerName,tin:a.taxpayerTin});
    }
    return [...parties.values()];
  }
  if(receipt.isWithholding)return receipt.deducteeName?[{name:receipt.deducteeName,tin:receipt.deducteeTin}]:[];
  return receipt.taxpayerName?[{name:receipt.taxpayerName,tin:receipt.taxpayerTin}]:[];
}

