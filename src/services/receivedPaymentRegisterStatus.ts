export type ReceivedPaymentRegisterStatusFilter='all'|'SIMULATED_SUCCESS'|'SIMULATED_INITIATED'|'recorded';

type ReceivedPaymentRegisterStatusRow={paymentStatus?:string|null};

export function receivedPaymentRegisterStatusOptions(language:'en'|'bn'):{
  value:Exclude<ReceivedPaymentRegisterStatusFilter,'all'>;label:string;
}[]{
  return [
    {value:'SIMULATED_SUCCESS',label:language==='bn'?'সম্পন্ন':'Completed'},
    {value:'SIMULATED_INITIATED',label:language==='bn'?'শুরু হয়েছে':'Initiated'},
    {value:'recorded',label:language==='bn'?'নথিভুক্ত — নিষ্পত্তি নিশ্চিত নয়':'Recorded — settlement not confirmed'},
  ];
}

export function matchesReceivedPaymentRegisterStatus(
  row:ReceivedPaymentRegisterStatusRow,
  status:ReceivedPaymentRegisterStatusFilter,
):boolean{
  return status==='all'||(row.paymentStatus??'recorded')===status;
}

export function filterReceivedPaymentRegisterStatus<T extends ReceivedPaymentRegisterStatusRow>(
  rows:readonly T[],
  status:ReceivedPaymentRegisterStatusFilter,
):T[]{
  return rows.filter(row=>matchesReceivedPaymentRegisterStatus(row,status));
}
