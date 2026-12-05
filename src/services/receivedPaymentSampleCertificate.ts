import type {ChallanReceipt,PaymentCategory} from '../types/tax';
import {getDemoUser} from '../data/demoUsers';
import {CATEGORY_LABELS} from '../data/paymentHeads';
import {V11_PAYMENT_OPTIONS} from '../data/v11PaymentOptions';
import {formatSourceHeadSection} from '../data/v11SourceHeads';
import {validCertificateTransactionId} from './transactionId';
import type {ReceivedPaymentCard} from './receivedPaymentNotificationCards';
import type {PaymentCertificateModel} from './paymentCertificateModel';

export type ReceivedPaymentSampleCertificate={profileId:string;receipt:ChallanReceipt;model:PaymentCertificateModel};

function categoryLabels(value:string){
  return Object.hasOwn(CATEGORY_LABELS,value)?CATEGORY_LABELS[value]:null;
}

function recordedHead(row:ReceivedPaymentCard['rows'][number]){
  const category=row.serviceCode??'';
  const catalog=row.headId&&/^\d+$/.test(row.headId)
    ?V11_PAYMENT_OPTIONS.find(head=>String(head.id)===row.headId&&
      (head.category===category||category==='OTHER_TAX_PAYMENT')):undefined;
  if(catalog)return {
    en:formatSourceHeadSection(catalog.economicCode, 'source-section')+' — '+catalog.nameEn,
    bn:formatSourceHeadSection(catalog.economicCode, 'source-section')+' — '+catalog.nameBn,
    code:catalog.economicCode,
    id:catalog.id,
    withholding:catalog.isWithholding,
  };
  const labels=categoryLabels(category);
  if(!labels)return null;
  const identifier=row.headId?.trim();
  return {
    en:identifier?labels.en+' (recorded head '+identifier+')':labels.en,
    bn:identifier?labels.bn+' (নথিভুক্ত খাত '+identifier+')':labels.bn,
    code:'',
    id:0,
    withholding:false,
  };
}

/** Build only from the active demo profile and its capability-scoped completed
 * notice allocations. No payer-wide receipt lookup or additional API call is
 * used. The document is explicitly a sample and is never server-verifiable. */
export function buildReceivedPaymentSampleCertificate(
  profileId:string,card:ReceivedPaymentCard,
):ReceivedPaymentSampleCertificate|null{
  const recipient=getDemoUser(profileId);
  if(!recipient||!validCertificateTransactionId(card.paymentId)||!card.completed||
     card.rows.length===0||card.rows.some(row=>row.paymentId!==card.paymentId||
       row.paymentStatus!=='SIMULATED_SUCCESS'||!Number.isSafeInteger(row.amountMinor)||
       row.amountMinor<=0||!row.assessmentYear.trim()||row.assessmentYear.length>30||
       !Number.isFinite(Date.parse(row.createdAt))||
       (row.recipientTin!==null&&row.recipientTin!==recipient.tin)))return null;
  const total=card.rows.reduce((sum,row)=>sum+BigInt(row.amountMinor),0n);
  if(total!==card.amountMinor||total<=0n||total>BigInt(Number.MAX_SAFE_INTEGER))return null;
  const totalMinor=Number(total);
  const payerNames=[...new Set(card.rows.map(row=>row.payerName?.trim()).filter((name):name is string=>Boolean(name)))];
  if(payerNames.length>1||(payerNames[0]??null)!==card.payerName)return null;
  const references=[...new Set(card.rows.map(row=>row.receiptReference?.trim()).filter((value):value is string=>Boolean(value)))];
  if(references.length>1)return null;
  const serviceCodes=[...new Set(card.rows.map(row=>row.serviceCode??''))];
  if(serviceCodes.some(code=>!categoryLabels(code)))return null;
  const heads=card.rows.map(recordedHead);
  if(heads.some(head=>head===null))return null;
  const headRows=heads as NonNullable<typeof heads[number]>[];
  const serviceLabels=serviceCodes.map(code=>categoryLabels(code)!);
  const date=card.createdAt;
  if(!Number.isFinite(Date.parse(date)))return null;
  const lines:PaymentCertificateModel['lines']=card.rows.map((row,index)=>({
    allocationId:row.eventId,
    recipientName:recipient.nameEn,
    recipientTin:recipient.tin,
    descriptionEn:headRows[index].en,
    descriptionBn:headRows[index].bn,
    economicCode:headRows[index].code||undefined,
    assessmentYear:row.assessmentYear,
    amountMinor:row.amountMinor,
  }));
  if(lines.reduce((sum,line)=>sum+line.amountMinor,0)!==totalMinor)return null;
  const reference=references[0]??('SAMPLE-'+card.paymentId.slice(0,8).toUpperCase());
  const model:PaymentCertificateModel={
    contractVersion:1,
    paymentTransactionId:card.paymentId,
    certificateReference:'SAMPLE-PC-'+card.paymentId,
    paymentReference:reference,
    paymentDate:date,
    payerName:card.payerName??'Name not available',
    serviceEn:serviceLabels.map(label=>label.en).join(', '),
    serviceBn:serviceLabels.map(label=>label.bn).join(', '),
    assessmentYears:[...new Set(card.rows.map(row=>row.assessmentYear))].sort(),
    totalMinor,
    lines,
    localPreview:true,
  };
  const legacy=card.rows.length===1&&card.rows[0].allocationId===null&&
    card.rows[0].eventId===card.paymentId+':legacy:1'&&card.rows[0].serviceCode==='TAX_WITH_RETURN'&&
    card.rows[0].headId==='125';
  if(card.rows.some(row=>row.allocationId===null)&&!legacy)return null;
  const receipt:ChallanReceipt={
    id:card.paymentId,
    paymentTransactionId:card.paymentId,
    challanNo:reference,
    tokenNumber:'',
    paymentCategory:(serviceCodes[0] as PaymentCategory),
    assessmentYear:card.rows[0].assessmentYear,
    payerName:card.payerName??'Name not available',
    payerTin:'',
    taxpayerName:recipient.nameEn,
    taxpayerTin:recipient.tin,
    isRepresentativePayment:true,
    taxZone:'',
    taxCircle:'',
    isWithholding:headRows.some(head=>head.withholding),
    items:card.rows.map((row,index)=>{
      const amount=row.amountMinor/100;
      return {headId:headRows[index].id,serviceCode:row.serviceCode as PaymentCategory,
        isWithholding:headRows[index].withholding,economicCode:headRows[index].code,
        headNameEn:headRows[index].en,taxAmount:amount,penaltyAmount:0,surchargeAmount:0,
        interestAmount:0,totalAmount:amount};
    }),
    ...(!legacy?{allocationItems:card.rows.map((row,index)=>({
      allocationId:row.allocationId??row.eventId,
      taxpayerName:recipient.nameEn,
      taxpayerTin:recipient.tin,
      paymentServiceEn:headRows[index].en,
      paymentServiceBn:headRows[index].bn,
      assessmentYear:row.assessmentYear,
      amountMinor:row.amountMinor,
      economicCode:headRows[index].code||undefined,
    }))}:{}),
    totalAmount:totalMinor/100,
    paymentMethod:'SIMULATED',
    gatewayTransactionId:'',
    treasuryStatus:'INITIATED',
    taxCreditStatus:'NOT_APPLICABLE',
    createdAt:date,
    completedAt:date,
    isSimulatedDemo:true,
  };
  return {profileId,receipt,model};
}

/** Fail closed if the local sample model no longer describes the entire
 * recipient-scoped card. This is a consistency check, not an authorization. */
export function assertReceivedPaymentSampleCertificateScope(
  profileId:string,card:ReceivedPaymentCard,result:ReceivedPaymentSampleCertificate,
):void{
  const recipient=getDemoUser(profileId);
  const {receipt,model}=result;
  const fail=():never=>{throw Error('Sample certificate does not match this recipient payment');};
  const reference=card.rows.find(row=>row.receiptReference?.trim())?.receiptReference?.trim()??
    ('SAMPLE-'+card.paymentId.slice(0,8).toUpperCase());
  if(!recipient||result.profileId!==profileId||!model.localPreview||model.paymentTransactionId!==card.paymentId||
     receipt.paymentTransactionId!==card.paymentId||receipt.isSimulatedDemo!==true||
     receipt.taxpayerTin!==recipient.tin||model.lines.length!==card.rows.length||
     model.totalMinor!==Number(card.amountMinor)||
     model.paymentReference!==reference||receipt.challanNo!==reference||
     receipt.completedAt!==card.createdAt||Math.round(receipt.totalAmount*100)!==model.totalMinor||
     model.lines.some((line,index)=>line.allocationId!==card.rows[index].eventId||
       line.amountMinor!==card.rows[index].amountMinor||
       line.assessmentYear!==card.rows[index].assessmentYear||
       line.recipientTin!==recipient.tin)||
     card.rows.some(row=>row.paymentStatus!=='SIMULATED_SUCCESS'))fail();
}
