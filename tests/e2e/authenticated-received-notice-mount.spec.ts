import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const backend = 'https://nbr-taxpay-test.invalid';
const owner = {
  id: '00000000-0000-4000-8000-000000000202',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'fixture-owner@example.invalid',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};
const receiptDate = '2026-09-01T12:00:00Z';
const fixtures = ['01', '02'].map((suffix, index) => {
  const paymentId = '00000000-0000-4000-8000-0000000005' + suffix;
  return {
    paymentId,
    eventId: paymentId + ':allocation:1',
    receiptReference: 'FIXTURE-' + suffix,
    assessmentYear: '2026-27',
    amountMinor: 28000 + index * 100,
    createdAt: '2026-08-0' + (index + 1) + 'T08:00:00Z',
    recipientTin: null,
    recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT',
    isRead: false,
  };
});

for (const language of ['en', 'bn'] as const) {
 for (const mode of ['legacy','gift','certificate'] as const) {
  const confirmed=mode!=='legacy';
  test(`authenticated account reviews consolidated received payments and persists explicit dismissal (${language}, ${mode})`, async ({ page }) => {
    test.skip(process.env.VITE_ACCOUNT_RECEIVED_NOTICES_ENABLED !== 'true', 'Requires the existing authenticated notice feature flag.');
    test.setTimeout(90000);
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const tokenClaims = Buffer.from(JSON.stringify({ sub: owner.id, aud: 'authenticated', exp: expiresAt })).toString('base64url');
    await page.addInitScript(({ user, token, expiresAt }) => {
      localStorage.setItem('sb-nbr-taxpay-test-auth-token', JSON.stringify({
        access_token: token, refresh_token: 'fixture-refresh', expires_at: expiresAt, user,
      }));
      if (!sessionStorage.getItem('fixture-welcome-initialized')) {
        sessionStorage.setItem('fixture-welcome-initialized', '1');
        sessionStorage.setItem('sohojkor.verified-auth-welcome.v1', user.id);
      }
    }, { user: owner, token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' + tokenClaims + '.fixture', expiresAt });

    const receivedFixtures=fixtures.map((fixture,index)=>confirmed?{...fixture,allocationId:'fixture-alloc-'+index,headId:'121',serviceCode:mode==='certificate'?'OTHER_TAX_PAYMENT':'GIFT_TAX',payerName:'Recorded payer',paymentStatus:'SIMULATED_SUCCESS'}:fixture);
    const acknowledged: string[] = [];
    const certificateReads: {paymentId:string;eventId:string}[] = [];
    let completedReads = 0;
    await page.route(backend + '/**', async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const respond = (json: unknown) => route.fulfill({ json, headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, apikey, content-type, prefer, x-client-info',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      } });
      if (request.method() === 'OPTIONS') return respond({});
      if (path === '/auth/v1/user') return respond(owner);
      if(path==='/rest/v1/rpc/taxpay_account_received_payment_certificate'){
        expect(request.headers().authorization).toBe('Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.'+tokenClaims+'.fixture');
        const fixture=receivedFixtures.find(row=>row.paymentId===request.postDataJSON().p_payment_id);
        expect(fixture).toBeTruthy();
        expect(request.postDataJSON().p_event_id).toBe(fixture!.eventId);
        certificateReads.push({paymentId:fixture!.paymentId,eventId:request.postDataJSON().p_event_id});
        if(mode!=='certificate')return respond(null);
        const index=receivedFixtures.indexOf(fixture!);
        return respond({id:fixture!.paymentId,paymentTransactionId:fixture!.paymentId,challanNo:fixture!.receiptReference,tokenNumber:'',paymentCategory:'OTHER_TAX_PAYMENT',assessmentYear:fixture!.assessmentYear,payerName:'Recorded payer',payerTin:'',isRepresentativePayment:true,taxZone:'',taxCircle:'',isWithholding:false,items:[],allocationItems:[{allocationId:'fixture-alloc-'+index,taxpayerName:'Recipient fixture',taxpayerTin:'111111111111',paymentServiceEn:'Advance Tax',paymentServiceBn:'অগ্রিম কর',assessmentYear:fixture!.assessmentYear,amountMinor:fixture!.amountMinor,economicCode:'64'}],totalAmount:fixture!.amountMinor/100,paymentMethod:'BKASH',gatewayTransactionId:fixture!.paymentId,treasuryStatus:'GATEWAY_SUCCESS',taxCreditStatus:'PENDING_RECONCILIATION',createdAt:fixture!.createdAt,completedAt:fixture!.createdAt,isSimulatedDemo:true});
      }
      if (path !== '/rest/v1/rpc/taxpay_account_received_payment_notices') return respond([]);
      expect(request.headers().authorization).toBe('Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' + tokenClaims + '.fixture');
      const { p_action, p_event_id, p_offset, p_limit } = request.postDataJSON();
      expect(Object.keys(request.postDataJSON()).sort()).toEqual(['p_action', 'p_event_id', 'p_limit', 'p_offset']);
      if (p_action === 'ack') {
        expect(receivedFixtures.map(row=>row.eventId)).toContain(p_event_id);
        expect(acknowledged).not.toContain(p_event_id);
        acknowledged.push(p_event_id);
        return respond({ eventId: p_event_id, isRead: true, acknowledgedAt: receiptDate });
      }
      expect(['unread','list']).toContain(p_action);
      const items = p_action==='list'?receivedFixtures.map(notice=>({...notice,isRead:acknowledged.includes(notice.eventId),acknowledgedAt:acknowledged.includes(notice.eventId)?receiptDate:null})):receivedFixtures.filter(notice => !acknowledged.includes(notice.eventId));
      if(p_action==='list')completedReads += 1;
      return respond({ items, total: items.length, offset: p_offset, limit: p_limit, hasMore: false });
    });

    const bangla = language === 'bn';
    await page.goto('/?action=history&lang=' + language);
    const continueToNotices = page.getByRole('button', { name: bangla ? 'বিজ্ঞপ্তি দেখুন' : 'Continue to notifications' });
    if(confirmed) await expect(continueToNotices).toHaveCount(0);
    else {await expect(continueToNotices).toBeVisible();await continueToNotices.click();}
    const popup=page.getByTestId('received-payment-card-list');
    const dialog=page.getByRole('dialog').filter({has:popup});
    await expect(popup.getByTestId('received-payment-card')).toHaveCount(2);
    await expect(dialog.getByRole('heading',{level:2})).toHaveText(bangla?'প্রাপ্ত পেমেন্ট':'Received payments');
    await expect(popup.getByTestId('received-payment-card-summary')).toHaveText(confirmed?(bangla?'আপনার পক্ষ থেকে ২টি পেমেন্ট করা হয়েছে।':'2 payments have been made on your behalf.'):(bangla?'প্রাপ্ত পেমেন্ট রেকর্ড ২টি।':'2 received payment records.'));
    await expect(dialog.getByTestId('received-notice-close')).toHaveCount(0);
    for(const fixture of [...receivedFixtures].reverse()){
      const card=popup.getByTestId('received-payment-card').filter({has:page.locator('time[datetime="'+fixture.createdAt+'"]')});
      await expect(card).toBeVisible();
      await expect(card).toContainText('2026-2027');
      if(confirmed)await expect(card).toContainText('Recorded payer');
      const view=card.getByRole('button',{name:bangla?'সনদ দেখুন':'View certificate',exact:true});
      await expect(card.getByRole('button',{name:bangla?'পেমেন্ট রিপোর্ট করুন':'Report payment',exact:true})).toBeVisible();
      const readsBeforeView=certificateReads.length;
      await view.click();
      const certificate=page.getByRole('dialog').filter({has:page.getByTestId(mode==='certificate'?'payment-certificate-document':'received-payment-certificate-unavailable')});
      await expect(certificate).toBeVisible();
      await expect(certificate).toContainText(fixture.receiptReference);
      await expect(certificate.getByRole('button',{name:bangla?'পেমেন্ট রিপোর্ট করুন':'Report payment',exact:true})).toBeVisible();
      await expect(certificate.getByRole('button',{name:bangla?'সংশোধনের আবেদন':'Apply for correction',exact:true})).toBeVisible();
      await expect(certificate.getByRole('button',{name:bangla?'আবার পরিশোধ':'Pay again',exact:true})).toHaveCount(0);
      if(mode==='certificate'){
        // A single event card must request exactly that server-backed event,
        // with no accidental grouped or other-card certificate fetch.
        expect(certificateReads.slice(readsBeforeView)).toEqual([{paymentId:fixture.paymentId,eventId:fixture.eventId}]);
        await expect(certificate.getByRole('button',{name:bangla?'সনদ প্রিন্ট':'Print certificate',exact:true})).toHaveCount(0);
        await expect(certificate.getByTestId('payment-certificate-line-row')).toHaveCount(1);
        await expect(certificate.getByRole('button',{name:bangla?'ডাউনলোড':'Download',exact:true})).toBeVisible();
      }else{
        await expect(certificate.getByRole('button',{name:bangla?'সনদ প্রিন্ট':'Print certificate',exact:true})).toHaveCount(0);
        await expect(certificate.getByRole('button',{name:bangla?'ডাউনলোড':'Download',exact:true})).toHaveCount(0);
        await expect(certificate.locator('dt')).toHaveCount(7);
      }
      await certificate.getByRole('button',{name:bangla?'ফিরে যান':'Back',exact:true}).click();
      await expect(popup.getByTestId('received-payment-card')).toHaveCount(2);
      await expect(view).toBeFocused();
      expect(acknowledged).toHaveLength(0);
    }
    await dialog.getByRole('button',{name:bangla?'বন্ধ করুন':'Close modal',exact:true}).click();
    await expect(popup).toHaveCount(0);
    const readsBeforeReload=completedReads;
    await page.reload();
    await expect.poll(()=>completedReads).toBeGreaterThan(readsBeforeReload);
    await expect(popup).toHaveCount(0);
    expect([...acknowledged].sort()).toEqual(receivedFixtures.map(row=>row.eventId).sort());
    const receivedActivity=page.getByTestId('recipient-activity-payments');
    await expect(receivedActivity).toHaveCount(0);
    const receivedTab=page.getByRole('button',{name:bangla?'প্রাপ্ত পেমেন্ট':'Received payments',exact:true});
    await receivedTab.click();
    await expect(receivedTab).toHaveAttribute('aria-current','page');
    await expect(page).toHaveURL(/activityView=received/);
    await page.reload();
    await expect(receivedTab).toHaveAttribute('aria-current','page');
    await expect(receivedActivity).toBeVisible();
    const expectedFixture=receivedFixtures[0];
    await receivedActivity.getByRole('searchbox').fill(expectedFixture.receiptReference);
    const summary=receivedActivity.getByTestId('recipient-completed-summary');
    await expect(summary).toContainText(confirmed?(bangla?'৫৬১':'561'):(bangla?'০':'0'));
    const receivedRow=receivedActivity.locator('tbody tr[data-clickable-row="true"], li.taxpay-mobile-table-card[role="button"]').filter({visible:true});
    await expect(receivedRow).toHaveCount(1);
    await expect(receivedRow).toBeVisible();
    await receivedRow.focus();
    await receivedRow.press('Enter');
    const details=page.getByRole('dialog',{name:bangla?'পেমেন্টের বিস্তারিত':'Payment details'});
    if(mode==='certificate'){
      const document=details.getByTestId('payment-certificate-document');
      await expect(document).toBeVisible();
      const reference=await document.locator('.payment-certificate-document__references > div').nth(1).locator('strong').innerText();
      const fixture=expectedFixture!;
      expect(reference).toBe(fixture.receiptReference);
      const amount='৳ '+new Intl.NumberFormat(bangla?'bn-BD':'en-IN',{minimumFractionDigits:0,maximumFractionDigits:2}).format(fixture!.amountMinor/100);
      await expect(document.getByTestId('payment-certificate-reference')).toContainText('SK-PC-'+fixture!.paymentId);
      await expect(document).toContainText('Recorded payer');
      await expect(document).toContainText(bangla?'বিকাশ':'bKash');
      await expect(document).toContainText(fixture!.assessmentYear);
      const expectedTimestamp=new Intl.DateTimeFormat(bangla?'bn-BD':'en-GB',{dateStyle:'medium',timeStyle:'short',hour12:true,timeZone:'Asia/Dhaka'}).format(new Date(fixture!.createdAt)).replace(/\b([ap])\.?m\.?\b/gi,(_,p:string)=>`${p.toUpperCase()}M`);
      await expect(document).toContainText(expectedTimestamp);
      await expect(document.getByTestId('payment-certificate-total')).toHaveText(amount);
      const line=document.getByTestId('payment-certificate-line-row');
      await expect(line).toHaveCount(1);
      await expect(line.locator('td').nth(0)).toContainText('Recipient fixture');
      await expect(line.locator('td').nth(0)).toContainText('111111111111');
      await expect(line.locator('td')).toHaveCount(5);
      await expect(line.locator('td').nth(2)).toContainText(bangla?'অগ্রিম কর':'Advance Tax');
      await expect(line.locator('td').nth(2)).toContainText('64');
      await expect(line.locator('td').nth(3)).toHaveText(fixture!.assessmentYear);
      await expect(line.locator('td').nth(4)).toHaveText(amount);
      await expect(document.getByTestId('payment-certificate-total-row')).toHaveText(amount);
      await expect(document.getByTestId('certificate-record-type')).toBeVisible();
      await expect(document).toContainText(bangla?'ট্রেজারি স্ক্রল ইস্যু হয়নি':'No Treasury scroll issued');
      await expect(document).toContainText(bangla?'সরকারি কর-ক্রেডিট সনদ':'not a government tax-credit certificate');
      await expect(details.getByRole('button',{name:bangla?'সংশোধনের আবেদন':'Apply for correction',exact:true})).toBeVisible();
      await expect(details.getByRole('button',{name:bangla?'আবার পরিশোধ':'Pay again',exact:true})).toHaveCount(0);
      const download=details.getByRole('button',{name:bangla?'ডাউনলোড':'Download',exact:true});
      await expect(download).toBeEnabled();
      const [pdf]=await Promise.all([page.waitForEvent('download',{timeout:60000}),download.click()]);
      expect(pdf.suggestedFilename()).toBe('Payment-certificate-'+fixture!.paymentId+'.pdf');
      const bytes=await readFile((await pdf.path())!);
      expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
      expect(bytes.length).toBeGreaterThan(1000);
      const print=details.getByRole('button',{name:bangla?'সনদ প্রিন্ট':'Print certificate',exact:true});
      await expect(print).toBeEnabled();
      // Capture the actual document handed to the browser print iframe without opening a system dialog.
      await page.evaluate(()=>{
        const original=Element.prototype.append;
        Element.prototype.append=function(...nodes:(Node|string)[]){
          for(const node of nodes){
            if(node instanceof HTMLIFrameElement&&node.title==='Payment certificate print'){
              node.addEventListener('load',()=>{
                const target=node.contentWindow;
                if(target)target.print=()=>{
                  const images=Array.from(node.contentDocument!.images);
                  document.documentElement.dataset.recipientPrint=JSON.stringify(images.map(image=>({width:image.naturalWidth,height:image.naturalHeight,source:image.src.startsWith('data:image/png;')})));
                  target.dispatchEvent(new Event('afterprint'));
                };
              },{once:true});
            }
          }
          original.apply(this,nodes);
        };
      });
      await print.click();
      await expect.poll(async()=>page.locator('html').getAttribute('data-recipient-print'),{timeout:60000}).not.toBeNull();
      const printed=JSON.parse((await page.locator('html').getAttribute('data-recipient-print'))!);
      expect(printed).toHaveLength(1);
      expect(printed[0].width).toBeGreaterThan(0);
      expect(printed[0].height).toBeGreaterThan(0);
      expect(printed[0].source).toBe(true);
      await expect(print).toBeEnabled();
    }else{
    await expect(details.locator('dt')).toHaveText(bangla?['যার মাধ্যমে পরিশোধ করা হয়েছে','করের ধরন','করবর্ষ','পেমেন্টের পরিমাণ','পেমেন্ট রেফারেন্স নম্বর','তারিখ ও সময়','পেমেন্টের অবস্থা']:['Facilitated by','Tax type','Assessment year','Payment amount','Payment reference number','Date and time','Payment status']);
      await expect(details.getByTestId('payment-certificate-document')).toHaveCount(0);
      await expect(details.getByRole('button',{name:bangla?'ডাউনলোড':'Download',exact:true})).toHaveCount(0);
      await expect(details.getByRole('button',{name:bangla?'সনদ প্রিন্ট':'Print certificate',exact:true})).toHaveCount(0);
      await expect(details.getByRole('status').filter({hasText:bangla?'এই রেকর্ডের সনদ পাওয়া যায়নি।':'A certificate is not available for this record.'})).toBeVisible();
    }
    await expect(details.getByRole('button',{name:bangla?'পেমেন্ট রিপোর্ট করুন':'Report payment',exact:true})).toBeVisible();
    await details.getByRole('button',{name:bangla?'বন্ধ করুন':'Close modal',exact:true}).click();
  });
}
}
