import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { localSupabaseEndpoints } from '../integration/localSupabaseEndpoints.mjs';

// Disposable-only. The local gateway has no Cloudflare client-IP header; forward
// a reserved documentation address through the real Edge HTTP request in this
// test only. The deployed function remains fail-closed for a missing gateway IP.
const enabled=process.env.TAXPAY_WS02_REAL_LOCAL_REPORT==='1';
test.skip(!enabled,'Requires allocated disposable Supabase and real local Edge');
test.use({storageState:{cookies:[],origins:[]}});

test('real local submission survives lost response and retry; SQL review is visible after reload',async({page,request},info)=>{
  test.setTimeout(90_000);
  const {origin,dbPort}=localSupabaseEndpoints();
  const endpoint=origin+'/functions/v1/taxpay-public-report';
  const apiKey=process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY!;
  expect(apiKey).toBeTruthy();
  const ip=info.project.name==='desktop-1280'?'192.0.2.21':'192.0.2.22';
  const headers={apikey:apiKey,'content-type':'application/json',origin:'http://127.0.0.1:4173','cf-connecting-ip':ip};
  for(const invalid of ['null','[]','{"action":"unexpected"}','{"category":["payment"],"details":"Disposable report test","submissionKey":"11111111-1111-4111-8111-111111111111"}']){
    const reply=await request.post(endpoint,{headers,data:invalid});
    expect(reply.status()).toBe(400);
  }
  const q=(statement:string)=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-At','-c',statement],{encoding:'utf8',env:{...process.env,PGHOST:'127.0.0.1',PGPORT:dbPort,PGDATABASE:'postgres',PGUSER:'postgres',PGPASSWORD:'postgres'}}).trim();
  const details='Disposable WS02 report '+info.project.name;
  let reference='';
  const submissions:string[]=[];
  await page.route(endpoint,async route=>{
    if(route.request().method()!=='POST'){await route.continue();return;}
    const data=route.request().postDataJSON();
    const upstream=await route.fetch({headers:{...route.request().headers(),...headers}});
    expect(upstream.status()).toBe(data.action==='status'?200:201);
    const actual=await upstream.json();
    expect(actual).not.toHaveProperty('source_hash');
    expect(actual).not.toHaveProperty('submission_key');
    if(data.action!=='status'){
      submissions.push(data.submissionKey);
      if(submissions.length===1){reference=actual.reference;await route.fulfill({status:503,contentType:'application/json',body:'{"error":"simulated lost response"}',headers:{'access-control-allow-origin':'http://127.0.0.1:4173'}});return;}
      expect(actual.reference).toBe(reference);
    }
    await route.fulfill({response:upstream});
  });
  await page.goto('/?action=incident');
  await page.getByLabel('Short description').fill(details);
  await page.getByRole('button',{name:'Review details'}).click();
  await page.getByRole('button',{name:'Submit report'}).click();
  await expect(page.getByRole('alert')).toContainText('Report not sent');
  await page.getByRole('button',{name:'Submit report'}).click();
  await expect(page.getByRole('heading',{name:'Report submitted'})).toBeVisible();
  expect(reference).toMatch(/^KRB-[A-F0-9]{12}$/);
  await expect(page.getByText(reference,{exact:true})).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toBe(submissions[0]);
  expect(q("select count(*) from public.taxpay_public_issue_reports where reference='"+reference+"'")).toBe('1');
  const collision=await request.post(endpoint,{headers,data:{category:'payment',details:details+' different',submissionKey:submissions[0]}});
  expect(collision.status()).toBe(400);
  // Service-role review RPC only; the separate Office bridge tests cover its
  // server authorization. This is not proof of a hosted Office session.
  q("set role service_role; select public.taxpay_review_public_issue(id,updated_at,'in_review','Disposable review','22222222-2222-4222-8222-222222222222'::uuid) from public.taxpay_public_issue_reports where reference='"+reference+"'");
  expect(q("select count(*) from public.taxpay_public_issue_review_history h join public.taxpay_public_issue_reports r on r.id=h.report_id where r.reference='"+reference+"' and h.previous_status='received' and h.next_status='in_review'")).toBe('1');
  await page.reload();
  await page.getByLabel('Report reference').fill(reference);
  await page.getByRole('button',{name:'Check status'}).click();
  await expect(page.getByRole('status').filter({hasText:'Current status:'})).toContainText('In review');
});
