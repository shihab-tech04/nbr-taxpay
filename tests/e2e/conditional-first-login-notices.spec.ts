import {expect,test,type Page} from '@playwright/test';
import {blockDisconnectedFunctions,completedDemoTransaction,seedDisconnectedRepository} from './disconnected-demo-fixtures';
import {V11_PAYMENT_OPTIONS} from '../../src/data/v11PaymentOptions';
import {getDemoUser} from '../../src/data/demoUsers';
import {formatRecipientCompletedMinor} from '../../src/services/recipientPaymentActivity';

const disconnected=process.env.VITE_SUPABASE_DISABLED==='true';
const paymentId='00000000-0000-4000-8000-000000009941';
const reference='FIRST-LOGIN-PAYMENT-001';
const amountMinor=12345;
const unrelatedAmountMinor=98765;
const allocationId='first-login-recipient-allocation';
const completedAt='2026-12-02T08:05:00.000Z';
const head=V11_PAYMENT_OPTIONS[0];

/** Synthetic preview identity only: these tests never write hosted notices. */
async function installPreviewWelcome(page:Page, language:'en'|'bn',hasRecipientPayment:boolean) {
  await page.addInitScript(({language}) => {
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({
      profileId:'user1',
      capability:'A'.repeat(43),
      paymentSessionId:'00000000-0000-4000-8000-000000000099',
      selectedListId:null,language,
    }));
    sessionStorage.setItem('sohojkor.preview-first-login-welcome.v1','user1');
  },{language});
  let reads=0;
  const mutations:string[]=[];
  if(disconnected){
    const common={headId:head.id,economicCode:head.economicCode,assessmentYear:'2026-27',
      zone:'Zone 7',circle:'Circle 11',range:'Range 4'};
    const allocations=[
      ...(hasRecipientPayment?[{...common,id:allocationId,recipient:'user1' as const,amountMinor}]:[]),
      {...common,id:'first-login-other-allocation',recipient:'user3' as const,amountMinor:unrelatedAmountMinor},
    ];
    await seedDisconnectedRepository(page,[completedDemoTransaction({
      id:paymentId,reference,payer:{kind:'account',id:'user2'},
      allocations,totalMinor:allocations.reduce((total,row)=>total+row.amountMinor,0),
      createdAt:completedAt,
    })]);
  }else{
    // Mock only the approved capability-scoped notice reads, not the retired
    // authorization feature. Both current and legacy read contracts are paged.
    const rows=hasRecipientPayment?[{
      eventId:paymentId+':'+allocationId,paymentId,allocationId,
      recipientTin:getDemoUser('user1')!.tin,serviceCode:head.category,headId:String(head.id),
      assessmentYear:'2026-27',amountMinor,receiptReference:reference,createdAt:completedAt,
      payerName:getDemoUser('user2')!.nameEn,paymentStatus:'SIMULATED_SUCCESS',
      isRead:false,acknowledgedAt:null,isDismissed:false,dismissedAt:null,
    }]:[];
    await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
      const data=route.request().postDataJSON() as {action?:string;offset?:number;limit?:number};
      if(['received-notices-unread','received-notices-list','received-notice-state-list'].includes(data?.action??'')){
        reads++;
        expect(route.request().headers()['x-taxpay-guest-capability']).toBe('A'.repeat(43));
        const offset=data.offset??0,limit=data.limit??100;
        await route.fulfill({status:200,contentType:'application/json',
          body:JSON.stringify({success:true,data:{items:rows.slice(offset,offset+limit),total:rows.length,offset,limit,hasMore:offset+limit<rows.length}})});
        return;
      }
      if(/^(received-notices-ack|received-notice-state-(dismiss|mark-read|mark-unread))$/.test(data?.action??'')){
        mutations.push(data.action!);
        await route.abort();
        return;
      }
      await route.continue();
    });
  }
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  return {reads:()=>reads,mutations,noRemote};
}

for(const language of ['en','bn'] as const) {
  for(const project of ['desktop-1280','mobile-375','mobile-320'] as const) {
    test(`no welcome popup without account-owned pending notices (${language}, ${project})`,async({page},info)=>{
      test.skip(info.project.name!==project,'Bilingual desktop and mobile first-login conditional');
      const fixture=await installPreviewWelcome(page,language,false);
      await page.goto('/?action=taxpayer_home'+(language==='bn'?'&lang=bn':''));
      await expect(page.getByTestId('dashboard-payment-analytics')).toBeVisible();
      if(!disconnected)await expect.poll(fixture.reads).toBeGreaterThan(0);
      await expect(page.getByTestId('first-login-welcome')).toHaveCount(0);
      await expect(page.getByRole('heading',{name:language==='bn'?'সহজকরে স্বাগতম':'Welcome to Sohojkor'})).toHaveCount(0);
      await expect(page.getByTestId('received-payment-card-list')).toHaveCount(0);
      expect(fixture.mutations).toEqual([]);
      expect(fixture.noRemote()).toBe(0);
    });

    test(`welcome button fits and advances to account-owned completed payment notice (${language}, ${project})`,async({page},info)=>{
      test.skip(info.project.name!==project,'Bilingual desktop and mobile first-login modal');
      const fixture=await installPreviewWelcome(page,language,true);
      await page.goto('/?action=taxpayer_home'+(language==='bn'?'&lang=bn':''));
      const welcome=page.getByTestId('first-login-welcome');
      await expect(welcome).toBeVisible();
      const dialog=page.getByRole('dialog').filter({has:welcome});
      const button=dialog.getByRole('button',{name:language==='bn'?'বিজ্ঞপ্তি দেখুন':'Continue to notifications'});
      await expect(button).toBeVisible();
      // Measure the settled target rather than fractional animation geometry.
      await dialog.evaluate(async element=>{
        await Promise.all(element.getAnimations().map(animation=>animation.finished.catch(()=>undefined)));
      });
      const dimensions=await button.evaluate(element=>{
        const bounds=element.getBoundingClientRect();
        const style=getComputedStyle(element);
        return {height:bounds.height,width:bounds.width,scrollWidth:element.scrollWidth,
          clientWidth:element.clientWidth,whiteSpace:style.whiteSpace};
      });
      expect(dimensions.height).toBeGreaterThanOrEqual(44);
      expect(dimensions.width).toBeGreaterThan(110);
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth+1);
      expect(dimensions.whiteSpace).toBe('normal');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await button.click();
      await expect(welcome).toHaveCount(0);
      await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('sohojkor.preview-first-login-welcome.v1'))).toBeNull();
      const list=page.getByTestId('received-payment-card-list');
      await expect(list).toBeVisible();
      await expect(list.getByTestId('received-payment-card')).toHaveCount(1);
      const card=list.locator('[data-testid="received-payment-card"][data-payment-id="'+paymentId+'"]');
      await expect(card).toBeVisible();
      await expect(card).toContainText(formatRecipientCompletedMinor(BigInt(amountMinor),language));
      await expect(card).not.toContainText(formatRecipientCompletedMinor(BigInt(unrelatedAmountMinor),language));
      await expect(card.getByRole('button',{name:language==='bn'?'সনদ দেখুন':'View certificate',exact:true})).toBeVisible();
      // Merely continuing from the welcome must not acknowledge unseen notices.
      expect(fixture.mutations).toEqual([]);
      if(disconnected){
        const states=await page.evaluate(()=>JSON.parse(localStorage.getItem('sohojkor.disconnected-demo-repository.v1')??'{}').notices??[]);
        expect(states).toEqual([]);
      }
      expect(fixture.noRemote()).toBe(0);
    });
  }
}
