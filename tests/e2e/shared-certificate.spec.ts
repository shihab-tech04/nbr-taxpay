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
 await expect(page.getByTestId('certificate-simulation-disclaimer')).toContainText('SIMULATION ONLY');
 await expect(page.getByTestId('universal-certificate-footer')).toContainText('not a government tax-credit certificate');
 await expect(page.getByTestId('universal-certificate-footer')).toContainText('SK-PC-'+id);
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
