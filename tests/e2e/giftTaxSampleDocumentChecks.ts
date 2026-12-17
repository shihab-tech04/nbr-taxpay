import {expect,type Locator,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

/** The application's sample PDF only: never assert official certificate issuance. */
export async function assertGiftSamplePdf(page:Page,sample:Locator,bn:boolean,path:string){
  const label=bn?'নমুনা ডাউনলোড':'Download sample';
  const scope=(await sample.getByRole('button',{name:label}).count())>0?sample:page.getByRole('dialog');
  const [file]=await Promise.all([page.waitForEvent('download'),scope.getByRole('button',{name:label}).click()]);
  expect(file.suggestedFilename()).toBe('Sohojkor-GIFT_TAX_SAMPLE_ONLY.pdf');
  expect(await file.failure()).toBeNull();
  const pdf=await readFile((await file.path())!);
  expect(pdf.subarray(0,5).toString()).toBe('%PDF-');
  expect(pdf.toString('latin1')).toContain('/Title (SIMULATION ONLY - NOT AN OFFICIAL CERTIFICATE)');
  expect(pdf.toString('latin1')).toMatch(/\/Count 1\b/);
  expect(pdf.length).toBeGreaterThan(10000);
  await file.saveAs(path);
}

/** Suppress only the OS print dialog, capturing the actual isolated frame
 * after its original load handler and image decoding reach window.print.
 * No application response, identity, eligibility or API is substituted. */
export async function assertGiftSamplePrint(page:Page,sample:Locator,bn:boolean,positive:boolean){
  await page.evaluate(()=>{
    const body=document.body;
    delete body.dataset.giftSamplePrintedText;
    const original=body.appendChild;
    body.appendChild=function<T extends Node>(node:T):T{
      if(node instanceof HTMLIFrameElement&&node.id==='gift-tax-sample-print-frame'){
        const handler=node.onload;
        body.appendChild=original;
        node.onload=function(event){
          const frameWindow=node.contentWindow;
          if(frameWindow)frameWindow.print=()=>{
            body.dataset.giftSamplePrintedText=frameWindow.document.body.innerText;
            frameWindow.dispatchEvent(new Event('afterprint'));
          };
          handler?.call(node,event);
        };
      }
      return original.call(body,node) as T;
    };
  });
  const label=bn?'নমুনা প্রিন্ট':'Print sample';
  const scope=(await sample.getByRole('button',{name:label}).count())>0?sample:page.getByRole('dialog');
  await scope.getByRole('button',{name:label}).click();
  await expect.poll(()=>page.evaluate(()=>document.body.dataset.giftSamplePrintedText??'')).toContain(bn?'সরকারি সনদ নয়':'NOT AN OFFICIAL CERTIFICATE');
  const printed=await page.evaluate(()=>document.body.dataset.giftSamplePrintedText??'');
  if(positive)expect(printed).toContain('SIM-GIFT-');
  else expect(printed).not.toContain('SIM-GIFT-');
  await expect(page.locator('#gift-tax-sample-print-frame')).toHaveCount(0);
}
