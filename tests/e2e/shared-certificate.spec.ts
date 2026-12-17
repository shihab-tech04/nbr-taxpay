import { expectApprovedPaymentCertificate } from './approved-payment-certificate-checks';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

const id='fd718297-1e32-421c-a951-987f4e92a991';
const record={
 id,service:'PENALTY',status:'SIMULATED_SUCCESS',amountMinor:260000,
 createdAt:'2026-10-18T08:00:00.000Z',
 details:{payerMode:'OTHER',payerName:'Md. Arif Rahman',payerTin:'9999999999999',taxpayerName:'Nusrat Jahan',taxpayerTin:'1111111111111',
 assessmentYear:'2026-27',receiptReference:'ACS-2026-000123',
 paymentMethod:'BKASH',taxZone:'Taxes Zone 1',taxCircle:'circle-1',
 lines:[{headId:120,economicCode:'120',headNameEn:'Penalty',
 taxAmount:0,penaltyAmount:2600,surchargeAmount:0,interestAmount:0,totalAmount:2600}]}
};
test.beforeEach(async ({page})=>{
 await page.route('**/functions/v1/demo-story1-taxpay/payments/*',route=>route.fulfill({
  status:200,contentType:'application/json',
  body:JSON.stringify({success:true,simulationOnly:true,data:{id:record.id,status:record.status,createdAt:record.createdAt,data:{origin:'TAXPAY_UI',service:record.service,amountMinor:record.amountMinor,details:record.details}}})
 }));
});
test('transaction-linked certificate uses the real TaxPay ReceiptView document',async({page})=>{
 await page.goto('/?action=payment_details&transactionId='+id);
 await expect(page.locator('.receipt-view__paper')).toBeVisible();
 await expect(page.locator('.receipt-view__paper')).toContainText('Md. Arif Rahman');
 await expect(page.locator('.receipt-view__paper')).toContainText('Nusrat Jahan');
 await expect(page.locator('.receipt-view__paper')).toContainText('9999999999999');
 await expect(page.locator('.receipt-view__paper')).toContainText('Penalty & Simple Interest');
 await expect(page.locator('.receipt-view__paper')).toContainText('ACS-2026-000123');
 await expect(page.locator('.receipt-view__paper')).toContainText('2,600');
 await expect(page.locator('.receipt-view__paper')).toContainText(id);
 await expect(page.getByTestId('payment-certificate-reference')).toContainText('SK-PC-'+id);
 await expect(page.locator('.receipt-view__paper').getByRole('heading', {name:'Payment Certificate'})).toBeVisible();
 await expect(page.getByTestId('universal-certificate-header')).toBeVisible();
 await expect(page.getByTestId('certificate-simulation-disclaimer')).toHaveCount(0);
 await expectApprovedPaymentCertificate(page.getByTestId('payment-certificate-document'));
 await expect(page.getByRole('button',{name:/View receipt|Print receipt|View payment certificate/})).toHaveCount(0);
 await expect(page.getByTestId('payment-certificate-reference')).toContainText('SK-PC-'+id);
 const link=page.getByTestId('certificate-verification-link');
 const url=new URL((await link.getAttribute('href'))!);
 expect(url.searchParams.get('action')).toBe('payment_details');
 expect(url.searchParams.get('transactionId')).toBe(id);
 expect([...url.searchParams.keys()]).toEqual(['action','transactionId']);
 await expect(page.getByTestId('certificate-verification').locator('img')).toHaveAttribute('src',/^data:image\/gif;base64,/);
 await expect(page.getByTestId('certificate-verification')).toContainText('authorized account or original payment session');
 await expect(page.locator('.receipt-view__status')).toHaveCount(0);
 await expect(page.locator('.receipt-view__paper')).not.toContainText('LEDGER CREDIT UNVERIFIED');
});
test('Authorized Download opens same TaxPay document as a PDF certificate',async({page})=>{
 const download=page.waitForEvent('download',{timeout:20000});
 await page.goto('/?action=payment_details&transactionId='+id+'&docAction=download');
 const result=await download;
 expect(result.suggestedFilename()).toBe('Payment-certificate-'+id+'.pdf');
 const path=await result.path();
 expect(path).toBeTruthy();
 const bytes=await readFile(path!);
 expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
 expect(bytes.toString('latin1')).toContain('/Subtype /Image');
 expect(bytes.toString('latin1')).toContain('Sohojkor Payment Certificate '+id);
 await expect(page.locator('.receipt-view__paper')).toBeVisible();
});
test('a nonmatching payment never falls back to locally generated sample receipt',async({page})=>{
 await page.route('**/functions/v1/demo-story1-taxpay/payments/*',route=>route.fulfill({
  status:404,contentType:'application/json',
  body:JSON.stringify({success:false,error:'NOT_FOUND'})
 }));
 await page.goto('/?action=payment_details&transactionId='+id);
 await expect(page.getByRole('alert')).toContainText('Payment record unavailable for this session');
 await expect(page.locator('.receipt-view__paper')).toHaveCount(0);
});

test('long certificate export repeats the formal header and never cuts a row or repeats the total',async({page})=>{
 test.setTimeout(120000);
 const lines=Array.from({length:34},()=>({...record.details.lines[0]}));
 const longRecord={...record,amountMinor:record.amountMinor*lines.length,details:{...record.details,lines}};
 await page.route('**/functions/v1/demo-story1-taxpay/payments/*',route=>route.fulfill({
  status:200,contentType:'application/json',body:JSON.stringify({success:true,simulationOnly:true,data:{id:longRecord.id,status:longRecord.status,createdAt:longRecord.createdAt,data:{origin:'TAXPAY_UI',service:longRecord.service,amountMinor:longRecord.amountMinor,details:longRecord.details}}})
 }));
 await page.goto('/?action=payment_details&transactionId='+id);
 await expect(page.getByTestId('payment-certificate-line-row')).toHaveCount(lines.length);
 const result=await page.evaluate(async()=>{
  const modulePath='/src/services/universalCertificateExport.ts';
  const {withCertificatePages}=await import(modulePath) as typeof import('../../src/services/universalCertificateExport');
  return withCertificatePages(document.querySelector<HTMLElement>('.receipt-view__paper')!,async pages=>pages.map(p=>({
   rows:p.querySelectorAll('tbody tr').length,
   header:!!p.querySelector('thead'),
   total:!!p.querySelector('[data-testid="payment-certificate-total-row"]'),
   subtotals:p.querySelectorAll('.payment-certificate-document__group-subtotal').length,
   identity:!!p.querySelector('.payment-certificate-document__cell-taxpayer'),
   verification:!!p.querySelector('[data-testid="certificate-verification"], [data-testid="certificate-local-preview"]'),
   legacyDisclosure:!!p.querySelector('[data-testid="certificate-record-type"]'),
   reference:p.querySelector('[data-testid="payment-certificate-reference"]')?.textContent,
   number:p.querySelector('.payment-certificate-document__page-number')?.textContent,
   height:p.getBoundingClientRect().height,
  })));
 });
 expect(result.length).toBeGreaterThan(1);
 expect(result.reduce((sum,p)=>sum+p.rows,0)).toBe(lines.length);
 expect(result.filter(p=>p.total)).toHaveLength(1);
 expect(result.at(-1)?.total).toBe(true);
 expect(result.reduce((n,p)=>n+p.subtotals,0)).toBe(1);
 for(const [index,p] of result.entries()){
   expect(p.rows).toBeGreaterThan(0);
   expect(p.header&&p.verification&&p.identity).toBe(true);
   expect(p.legacyDisclosure).toBe(false);
   expect(p.reference).toContain('SK-PC-'+id);
   expect(p.number).toBe('Page '+(index+1)+' / '+result.length);
   expect(p.height).toBeLessThanOrEqual(1031);
 }
 const download=page.waitForEvent('download',{timeout:60000});
 await page.getByRole('button',{name:'Download',exact:true}).click();
 const file=await download;
 expect(file.suggestedFilename()).toBe('Payment-certificate-'+id+'.pdf');
 const bytes=await readFile((await file.path())!);
 expect(bytes.toString('latin1')).toMatch(/\/Count [2-9]/);
});

 test('the document renderer has no legacy receipt switch and retains verified record identity',async({page})=>{
 await page.goto('/?action=payment_details&transactionId='+id);
 const paper=page.locator('.receipt-view__paper');
 await expect(paper.getByTestId('universal-certificate-header')).toHaveCount(1);
 await expect(paper.getByTestId('payment-certificate-document')).toBeVisible();
 await expect(paper.getByTestId('payment-record-readonly')).toHaveCount(0);
 await expect(paper.locator('.receipt-view__summary')).toHaveCount(0);
 await expect(page.getByRole('button',{name:/View receipt|Print receipt/})).toHaveCount(0);
 await expect(page.getByTestId('payment-certificate-reference')).toContainText('SK-PC-'+id);
 });
