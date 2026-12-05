import type {Page} from '@playwright/test';
import type {DemoActor,DemoLocalAllocation,DemoLocalTransaction,DemoService} from '../../src/services/disconnectedDemoRepository';
import type {DemoAuthorization} from '../../src/services/demoAuthorizations';

export const DISCONNECTED_DEMO_REPOSITORY_KEY='sohojkor.disconnected-demo-repository.v1';
export const DEMO_AUTH_STORAGE_KEY='taxpay-synthetic-authorizations-v1';

export function completedDemoTransaction(input:{
  id:string;
  payer:DemoActor;
  allocations:DemoLocalAllocation[];
  totalMinor:number;
  service?:DemoService;
  reference?:string;
  method?:string;
  createdAt?:string;
}):DemoLocalTransaction{
  const createdAt=input.createdAt??'2026-12-02T00:00:00.000Z';
  const service=input.service??'INCOME_TAX';
  return {
    id:input.id,
    idempotencyKey:`e2e-${input.id}`,
    reference:input.reference??`SIM-E2E-${input.id.slice(0,12)}`,
    service,
    allocations:input.allocations,
    details:{localServiceCode:input.allocations[0]?.serviceCode??service},
    payer:input.payer,
    method:input.method??'BKASH',
    status:'COMPLETED',
    simulationOnly:true,
    totalMinor:input.totalMinor,
    createdAt,
    updatedAt:createdAt,
    completedAt:createdAt,
  };
}

export async function seedDisconnectedRepository(page:Page,transactions:DemoLocalTransaction[],actor?:DemoActor,
  options:{hasStoryPayment?:boolean}={}){
  await page.addInitScript(({key,transactions,actor,hasStoryPayment})=>{
    localStorage.setItem(key,JSON.stringify({version:1,transactions,notices:[],cases:[]}));
    if(actor?.kind==='account')sessionStorage.setItem('taxpay-taxpayer-preview-user',actor.id);
    if(actor?.kind==='guest')sessionStorage.setItem('taxpay-guest-simulation-session',actor.id);
    if(hasStoryPayment)sessionStorage.setItem('taxpay-guest-story-payment','true');
    else sessionStorage.removeItem('taxpay-guest-story-payment');
  },{key:DISCONNECTED_DEMO_REPOSITORY_KEY,transactions,actor,hasStoryPayment:options.hasStoryPayment??false});
}

export async function seedDisconnectedAuthorizations(page:Page,rows:DemoAuthorization[]){
  await page.addInitScript(({key,rows})=>localStorage.setItem(key,JSON.stringify(rows)),
    {key:DEMO_AUTH_STORAGE_KEY,rows});
}

export async function writeDisconnectedAuthorizations(page:Page,rows:DemoAuthorization[]){
  await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify(rows)),
    {key:DEMO_AUTH_STORAGE_KEY,rows});
}

export async function blockDisconnectedFunctions(page:Page){
  let requests=0;
  await page.route('**/functions/v1/**',async route=>{
    requests++;
    await route.abort();
  });
  return ()=>requests;
}
