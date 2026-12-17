import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const capability='A'.repeat(43),paymentSessionId='00000000-0000-4000-8000-000000004444';
const paymentId='00000000-0000-4000-8000-000000005511',eventId=paymentId+':allocation:1';
const reportId='00000000-0000-4000-8000-000000005512',allocationId='recipient-alloc-01';
const createdAt='2026-11-25T10:30:00Z',reason='I do not recognize this payment.\nAdditional fixture information.';
for(const language of ['en','bn'] as const){
 test('fictional recipient sees completed allocations only and can view its sample certificate before reporting ('+language+')',async({page})=>{
  test.skip(process.env.VITE_RECIPIENT_NOTICE_FEED_ENABLED!=='true','Requires existing fictional recipient feed flag.');
  const bn=language==='bn';
  const tr=(en:string,বাংলা:string)=>bn?বাংলা:en;
  await page.addInitScript(()=>{
   Object.defineProperty(window,'print',{configurable:true,value:()=>{
    (window as Window&{__ws04PrintCalled?:boolean}).__ws04PrintCalled=true;
   }});
  });
  const settings={profileId:'user2',capability,paymentSessionId,language,selectedListId:null};
  let read=false,completed=false,reported=false,officeAck=false,reviewed=false,posts=0,requestKey:string|undefined,extraRows=false,certificateCalls=0;
  const notice=()=>({eventId,paymentId,allocationId,recipientTin:null,serviceCode:'GIFT_TAX',headId:'GIFT',assessmentYear:'2026-27',amountMinor:12345,receiptReference:'FIXTURE-5511',createdAt,payerName:'Recorded payer',paymentStatus:completed?'SIMULATED_SUCCESS':'SIMULATED_INITIATED',isRead:read,acknowledgedAt:read?createdAt:null});
  const report=()=>({id:reportId,paymentId,originalReference:'FIXTURE-5511',allocationId,allocationIndex:0,caseKind:'UNSOLICITED_PAYMENT_REPORT',recipientEventId:eventId,paymentCompleted:completed,currentAY:'2026-27',proposedAY:'2026-27',currentCircle:'',proposedCircle:'',currentHeadCode:'GIFT',proposedHeadCode:'GIFT',reason,createdAt,status:'RECORDED',officeSyncState:officeAck?'ACKNOWLEDGED':'PENDING',reviewState:reviewed?'APPROVED':'PENDING_OFFICER'});
  await page.addInitScript(s=>{
   if(!sessionStorage.getItem('fixture-session-initialized')){
    sessionStorage.setItem('fixture-session-initialized','1');
    sessionStorage.setItem('taxpay-taxpayer-preview-user',s.profileId);
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify(s));
   }
  },settings);
  await page.route('**/auth/v1/user',route=>route.fulfill({status:401,json:{}}));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
   const input=route.request().postDataJSON() as Record<string,unknown>;
   const send=(data:unknown)=>route.fulfill({json:{success:true,data}});
   if(input.action==='demo-settings'||input.action==='demo-login')return send(settings);
   if(input.action==='received-payment-certificate'){certificateCalls++;return route.fulfill({status:404,json:{success:false}});}
   if(input.action==='received-notices-ack'){
    expect(route.request().headers()['x-taxpay-guest-capability']).toBe(capability);
    expect(input.eventId).toBe(eventId);read=true;return send({eventId,isRead:true,acknowledgedAt:createdAt});
   }
   if(input.action==='received-notices-list'||input.action==='received-notices-unread'){
    expect(route.request().headers()['x-taxpay-guest-capability']).toBe(capability);
    const items=input.action==='received-notices-unread'&&read?[]:[notice()];
    if(extraRows&&input.action==='received-notices-list'){
      for(let n=0;n<11;n++){
        const id='00000000-0000-4000-8000-'+String(6000+n).padStart(12,'0');
        items.push({...notice(),paymentId:id,eventId:id+':allocation:1',allocationId:'fixture-extra-'+n,
          receiptReference:'FIXTURE-EXTRA-'+n,...(n===0?{headId:'121',serviceCode:'ADVANCE_TAX'}:{}),paymentStatus:n===0?'SIMULATED_INITIATED':'SIMULATED_SUCCESS',isRead:true,acknowledgedAt:createdAt});
      }
    }
    return send({items,total:items.length,offset:input.offset,limit:input.limit,hasMore:false});
   }
   if(['lists','people','payment-draft-list'].includes(String(input.action)))return send([]);
   if(input.action==='open')return send({active:true});
   return route.fulfill({status:404,json:{success:false}});
  });
  await page.route('**/functions/v1/demo-story1-taxpay/**',async route=>{
   const request=route.request(),url=new URL(request.url());
   const send=(data:unknown)=>route.fulfill({json:{success:true,simulationOnly:true,data}});
   if(url.pathname.endsWith('/corrections/notices')){
    const items=reported?[{eventId:'fixture-status-1',requestId:reportId,code:reviewed?'REPORT_APPROVED':'REPORT_RECORDED',reference:'FIXTURE-5511',createdAt,detail:null,isRead:false}]:[];
    return send({items,unreadCount:items.length});
   }
   if(url.pathname.endsWith('/corrections')){
    expect(request.headers()['x-taxpay-guest-capability']).toBe(capability);
    if(request.method()==='GET')return send(reported?[report()]:[]);
    const body=request.postDataJSON();
    expect(body).toMatchObject({caseKind:'UNSOLICITED_PAYMENT_REPORT',eventId,reason});
    expect(Object.keys(body).sort()).toEqual(['caseKind','eventId','reason','requestKey']);
    if(requestKey)expect(body.requestKey).toBe(requestKey);else requestKey=body.requestKey;
    posts++;
    if(posts===1)return route.fulfill({status:503,json:{success:false}});
    reported=true;
    if(posts===3){officeAck=true;}
    return send(report());
   }
   if(url.pathname.endsWith('/profile-history')||url.pathname.endsWith('/authorizations'))return send([]);
   return route.fulfill({status:404,json:{success:false}});
  });
  const initialNoticeRead=page.waitForResponse(response=>response.url().includes('/taxpay-guest-beneficiaries')&&
    response.request().method()==='POST'&&response.request().postDataJSON()?.action==='received-notices-list');
  await page.goto('/?action=taxpayer_home&lang='+language);
  await initialNoticeRead;
  const popup=page.getByTestId('received-payment-card-list');
  await expect(popup).toHaveCount(0);
  // Reproduce the hosted race: a recipient payment arrives while Gift Tax is open.
  const rail=page.getByRole('complementary',{name:tr('Taxpayer desktop navigation','করদাতা ডেস্কটপ নেভিগেশন')});
  const desktopMenu=rail.getByRole('button',{name:tr('Pay Tax menu','কর পরিশোধের মেনু')});
  if(await desktopMenu.isVisible())await desktopMenu.click();
  else {
    // The signed-in dock has a distinct accessible name from the retired
    // floating Pay tax action. Exercise the same actual menu and journey.
    const mobilePay=page.getByRole('button',{name:tr('Pay — select payment type','কর পরিশোধের ধরন নির্বাচন'),exact:true});
    await expect(mobilePay).toBeVisible();
    await mobilePay.click();
  }
  await page.getByRole('menuitem',{name:tr('Gift tax','দানকর'),exact:true}).click();
  const gift=page.getByTestId('gift-tax-entry-form');
  await expect(gift).toBeVisible();
  const arrival=page.waitForResponse(response=>response.url().includes('/taxpay-guest-beneficiaries')&&
    response.request().postDataJSON()?.action==='received-notices-list'&&response.ok());
  completed=true;
  await arrival;
  await expect(gift).toBeVisible();
  await expect(popup).toHaveCount(0);
  expect(read).toBe(false);
  await page.getByRole('dialog').filter({has:gift}).getByRole('button',{name:tr('Close Gift Tax','দানকর বন্ধ করুন')}).click();
  await page.getByRole('button',{name:tr('Discard tax payment','কর পরিশোধ বাদ দিন'),exact:true}).click();
  await expect(gift).toHaveCount(0);
  await expect(popup).toBeVisible();
  expect(read).toBe(false);
  const initial=page.getByRole('dialog',{name:tr('Received payments','প্রাপ্ত পেমেন্ট')});
  await expect(initial).toBeVisible();
  await expect(initial.getByTestId('received-payment-card-summary')).toHaveText(tr('A payment has been made on your behalf.','আপনার পক্ষ থেকে একটি পেমেন্ট করা হয়েছে।'));
  await expect(popup.getByTestId('received-payment-card')).toHaveCount(1);
  await expect(popup).toContainText('Recorded payer');
  const viewCertificate=popup.getByRole('button',{name:tr('View certificate','সনদ দেখুন'),exact:true});
  await expect(viewCertificate).toBeVisible();
  await viewCertificate.click();
  let certificate=page.getByRole('dialog').filter({has:page.getByTestId('payment-certificate-document')});
  await expect(certificate).toBeVisible();
  await expect(certificate.getByTestId('payment-certificate-document')).toContainText(tr('Sample payment certificate','নমুনা পেমেন্ট সনদ'));
  await expect(certificate.getByTestId('payment-certificate-line-row')).toHaveCount(1);
  await expect(certificate.getByRole('button',{name:tr('Report payment','পেমেন্ট রিপোর্ট করুন'),exact:true})).toBeVisible();
  await expect(certificate.getByRole('button',{name:tr('Download','ডাউনলোড'),exact:true})).toBeVisible();
  await expect(certificate.getByRole('button',{name:tr('Apply for correction','সংশোধনের আবেদন'),exact:true})).toBeVisible();
  const print=certificate.getByRole('button',{name:tr('Print certificate','সনদ প্রিন্ট'),exact:true});
  await expect(print).toHaveCount(0);
  await expect(certificate.getByRole('button',{name:tr('Pay again','আবার পরিশোধ'),exact:true})).toHaveCount(0);
  await certificate.getByRole('button',{name:tr('Back','ফিরে যান'),exact:true}).click();
  await expect(viewCertificate).toBeFocused();
  await viewCertificate.click();
  certificate=page.getByRole('dialog').filter({has:page.getByTestId('payment-certificate-document')});
  const pdfDownload=page.waitForEvent('download');
  await certificate.getByRole('button',{name:tr('Download','ডাউনলোড'),exact:true}).click();
  const downloaded=await pdfDownload;
  expect(downloaded.suggestedFilename()).toContain('Sample-payment-certificate-');
  const pdfPath=await downloaded.path();
  expect(pdfPath).toBeTruthy();
  expect((await readFile(pdfPath!)).subarray(0,5).toString('ascii')).toBe('%PDF-');
  expect(certificateCalls).toBe(0);
  await certificate.getByRole('button',{name:tr('Back','ফিরে যান'),exact:true}).click();
  await initial.getByRole('button',{name:tr('Report payment','পেমেন্ট রিপোর্ট করুন'),exact:true}).click();
  const dialog=page.getByRole('dialog',{name:tr('Report payment','পেমেন্ট রিপোর্ট করুন'),exact:true});
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/action=corrections/);
  const submit=dialog.getByRole('button',{name:tr('Submit report','রিপোর্ট জমা দিন'),exact:true});
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole('heading',{name:tr('Report unknown or unauthorized payment','অপরিচিত বা অননুমোদিত পেমেন্ট রিপোর্ট করুন'),exact:true})).toBeVisible();
  await expect(dialog.locator('dt')).toHaveText(bn?['পেমেন্ট রেফারেন্স নম্বর','পেমেন্টের তারিখ ও সময়','করের ধরন','করবর্ষ','পেমেন্টের পরিমাণ','যার মাধ্যমে পরিশোধ করা হয়েছে']:['Payment reference number','Payment date and time','Tax type','Assessment year','Payment amount','Facilitated by']);
  await expect(dialog.getByRole('button',{name:tr('Cancel','বাতিল করুন'),exact:true})).toBeVisible();
  const select=dialog.getByRole('combobox',{name:tr('Reason for reporting','রিপোর্টের কারণ')});
  await expect(select).toBeVisible();
  await expect(select).toHaveValue('');
  await select.selectOption('I do not recognize this payment.');
  await dialog.getByRole('textbox').fill('Additional fixture information.');
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await submit.click();
  await expect(dialog).toContainText(reportId);
  await expect(dialog.getByTestId('recipient-report-current-status')).toHaveText(tr('Reported','রিপোর্টকৃত'));
  await expect(dialog.getByTestId('recipient-report-confirmation')).toContainText(tr('Office delivery is not confirmed. You can retry.','অফিসে পৌঁছানো নিশ্চিত হয়নি। আবার চেষ্টা করতে পারেন।'));
  await dialog.getByRole('button',{name:tr('Retry Office delivery','অফিসে আবার পাঠান'),exact:true}).click();
  await expect(dialog.getByTestId('recipient-report-current-status')).toHaveText(tr('Reported','রিপোর্টকৃত'));
  await expect(dialog.getByTestId('recipient-report-confirmation')).toContainText(tr('Office delivery confirmed.','অফিসে পৌঁছানো নিশ্চিত হয়েছে।'));
  await expect(dialog.getByRole('button',{name:tr('Retry Office delivery','অফিসে আবার পাঠান'),exact:true})).toHaveCount(0);
  // Office acknowledgement and decision must precede payment completion.
  reviewed=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(dialog.getByTestId('recipient-report-current-status')).toHaveText(tr('Report resolved','রিপোর্ট নিষ্পত্তিকৃত'));
  completed=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(dialog).toContainText(reportId);
  await dialog.locator('.taxpay-modal__footer').getByRole('button',{name:tr('Close','বন্ধ করুন'),exact:true}).click();
  await expect(popup).toBeVisible();
  await page.getByRole('dialog').filter({has:popup}).getByRole('banner').getByRole('button',{name:tr('Close modal','বন্ধ করুন'),exact:true}).click();
  await expect(popup).toHaveCount(0);
  // The durable payment register belongs to Payments & Activity, not Notifications.
  await page.goto('/?action=notifications&lang='+language);
  await expect(page.getByTestId('received-payment-notice-register')).toHaveCount(0);
  await page.goto('/?action=history&lang='+language);
  await expect(page.getByTestId('recipient-activity-payments')).toHaveCount(0);
  await page.getByRole('button',{name:tr('Received payments','প্রাপ্ত পেমেন্ট'),exact:true}).click();
  await expect(page).toHaveURL(/activityView=received/);
  const register=page.getByTestId('recipient-activity-payments');
  const firstReceived=(scope:typeof register)=>scope.locator('tbody tr[data-clickable-row="true"], li.taxpay-mobile-table-card[role="button"]').filter({visible:true}).first();
  await expect(register.getByTestId('recipient-register-payment-status').filter({visible:true}).first()).toHaveText(tr('Report resolved','রিপোর্ট নিষ্পত্তিকৃত'));
  await expect(firstReceived(register)).toBeVisible();
  await expect(firstReceived(register).locator('button')).toHaveCount(0);
  await firstReceived(register).click();
  const firstDetails=page.getByRole('dialog',{name:tr('Payment certificate','পেমেন্ট সনদ'),exact:true});
  await expect(firstDetails).toContainText('FIXTURE-5511');
  await firstDetails.getByRole('button',{name:tr('Report payment','পেমেন্ট রিপোর্ট করুন'),exact:true}).click();
  await expect(dialog).toContainText(reportId);
  await expect(dialog.getByRole('textbox')).toBeDisabled();
  await dialog.locator('.taxpay-modal__footer').getByRole('button',{name:tr('Close','বন্ধ করুন'),exact:true}).click();
  await page.goto('/?action=history&activityView=received&lang='+language);
  const activity=page.getByTestId('recipient-activity-payments');
  await expect(firstReceived(activity)).toContainText('Recorded payer');
  await expect(activity.getByTestId('recipient-register-payment-status').filter({visible:true}).first()).toHaveText(tr('Report resolved','রিপোর্ট নিষ্পত্তিকৃত'));
  await expect(firstReceived(activity).locator('button')).toHaveCount(0);
  await firstReceived(activity).click();
  await expect(page.getByRole('dialog',{name:tr('Payment certificate','পেমেন্ট সনদ'),exact:true}).getByRole('button',{name:tr('Apply for correction','সংশোধনের আবেদন'),exact:true})).toBeVisible();
  await page.getByRole('dialog',{name:tr('Payment certificate','পেমেন্ট সনদ'),exact:true}).getByRole('button',{name:tr('Report payment','পেমেন্ট রিপোর্ট করুন'),exact:true}).click();
  await expect(dialog).toContainText(reportId);
  expect(posts).toBe(3);
  // Existing report flow above remains unchanged. Exercise the shared register
  // with additional acknowledged fictional records and no new financial writes.
  extraRows=true;
  await page.goto('/?action=history&activityView=received&lang='+language);
  const paged=page.getByTestId('recipient-activity-payments');
  const filter=paged.getByRole('button',{name:tr('Filter','ফিল্টার'),exact:true});
  const advanced=paged.getByTestId('received-payment-filters');
  const paging=paged.locator('.taxpay-table-pagination');
  await expect(filter).toHaveAttribute('aria-expanded','false');
  await expect(advanced).toHaveCount(0);
  await expect(paging).toContainText('1–10');
  await expect(paging).toContainText('12');
  await paging.getByRole('button',{name:tr('Next','পরের'),exact:true}).click();
  await expect(paging).toContainText('11–12');
  await filter.click();
  await expect(advanced).toBeVisible();
  await expect(advanced.getByLabel(tr('Read status','পঠিত অবস্থা'))).toHaveCount(0);
  await expect(paged.getByRole('button',{name:tr('Mark as read','পঠিত করুন'),exact:true})).toHaveCount(0);
  await expect(paged.getByText(tr('Read','পঠিত'),{exact:true})).toHaveCount(0);
  const paymentStatus=advanced.getByLabel(tr('Payment status','পেমেন্টের অবস্থা'));
  await paymentStatus.selectOption('REPORT_RESOLVED');
  await expect(paging).toContainText('1–1');
  await paymentStatus.selectOption('RECORDED');
  await expect(paging).toContainText('11');
  await paged.getByRole('searchbox',{name:tr('Find a received payment','প্রাপ্ত পেমেন্ট খুঁজুন')}).fill('FIXTURE-EXTRA-0');
  await expect(paging).toContainText('1–1');
  await firstReceived(paged).click();
  await expect(page.getByRole('dialog',{name:tr('Payment details','পেমেন্টের বিস্তারিত')})).toContainText('FIXTURE-EXTRA-0');
  await page.getByRole('dialog',{name:tr('Payment details','পেমেন্টের বিস্তারিত')}).getByRole('button',{name:tr('Close modal','বন্ধ করুন'),exact:true}).last().click();
  await expect(paged.getByTestId('recipient-payment-head').filter({visible:true}).first()).toContainText('Sec. 64');
  const csvPromise=page.waitForEvent('download');
  await paged.getByTestId('received-payment-export').click();
  const csv=await readFile((await (await csvPromise).path())!,'utf8');
  expect(csv).toContain('FIXTURE-EXTRA-0');expect(csv).toContain('Sec. 64');expect(csv).not.toContain('FIXTURE-5511');
  expect(csv).not.toContain('fixture-extra-0');
  await paymentStatus.selectOption('all');
  await paged.getByRole('searchbox',{name:tr('Find a received payment','প্রাপ্ত পেমেন্ট খুঁজুন')}).fill('');
  await advanced.getByLabel(tr('From date','শুরুর তারিখ')).fill('2026-11-26');
  await expect(paged).toContainText(tr('No received payments match these filters.','এই ফিল্টারে কোনো প্রাপ্ত পেমেন্ট নেই।'));
  await filter.click();
  await expect(advanced).toHaveCount(0);
  await paged.getByRole('button',{name:tr('Clear filters','ফিল্টার মুছুন'),exact:true}).click();
  await expect(paging).toContainText('1–10');
  await paging.getByLabel(tr('Rows per page','প্রতি পৃষ্ঠায় রেকর্ড')).selectOption('25');
  await expect(paging).toContainText('1–12');
  await paged.getByRole('searchbox',{name:tr('Find a received payment','প্রাপ্ত পেমেন্ট খুঁজুন')}).fill('FIXTURE-5511');
  await expect(paging).toContainText('1–1');
  await firstReceived(paged).click();
  await expect(page.getByRole('dialog',{name:tr('Payment certificate','পেমেন্ট সনদ'),exact:true})).toContainText('FIXTURE-5511');
  expect(posts).toBe(3);
 });
}
