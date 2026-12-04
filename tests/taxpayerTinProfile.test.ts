import test from 'node:test';
import assert from 'node:assert/strict';
import {isWellFormedTinProfile,type TaxpayerTinProfile} from '../src/contracts/taxpayerTinProfile';

const certificate:TaxpayerTinProfile={
  source:'REVIEWED_CERTIFICATE',sourceUpdatedAt:'2026-06-04T17:06:20+06:00',
  tin:'577935451798',taxpayerName:'TAX NAME',taxpayerStatus:'Individual',
  tinType:null,tinSubtype:null,registeredOn:null,userType:null,
  localTaxpayer:null,previousTin:'Not Applicable',
  taxesCircle:'Circle-245 (Company)',taxesZone:'12, Dhaka',taxesRange:null,
  district:'Dhaka',country:'Bangladesh',
  registeredAddress:'Dhaka, 1122, Dhaka, Bangladesh',
  currentAddress:'Dhaka, 1122, Dhaka, Bangladesh',
  mobileNumber:null,emailAddress:null,certificateIssuedOn:'2026-01-19',
  certificateLastUpdatedOn:'2026-06-04',issuingOfficer:'Deputy Commissioner of Taxes',
  taxOfficeAddress:null,taxOfficePhone:null,lastLoginAt:null
};
test('12-digit certificate record can be represented without inventing omitted dashboard fields',()=>{
  assert.equal(isWellFormedTinProfile(certificate),true);
  assert.equal(certificate.registeredOn,null);
  assert.equal(certificate.taxesRange,null);
});
test('13-digit fictional TaxPay identity is not treated as an official e-TIN',()=>{
  assert.equal(isWellFormedTinProfile({...certificate,tin:'1111111111111'}),false);
});
test('profile without source timestamp must not be presented as linked',()=>{
  assert.equal(isWellFormedTinProfile({...certificate,sourceUpdatedAt:'not-a-date'}),false);
  assert.equal(isWellFormedTinProfile(null),false);
});

test('user1 reference profile matches uploaded e-TIN and dashboard fields without changing payment identity',async()=>{
  const {USER1_FICTIONAL_TIN_PROFILE:sample}=await import('../src/data/user1FictionalTinProfile');
  assert.equal(sample.source,'REVIEWED_CERTIFICATE');
  assert.equal(sample.tin,'577935451798');
  assert.equal(isWellFormedTinProfile(sample),true);
  const {DEMO_USERS}=await import('../src/data/demoUsers');
  assert.equal(DEMO_USERS.user1.tin,'1111111111111');
  assert.notEqual(DEMO_USERS.user1.tin,sample.tin);
  assert.equal(sample.taxesCircle,'Circle-245 (Company)');
  assert.equal(sample.taxesZone,'Taxes Zone-12, Dhaka');
  assert.equal(sample.registeredAddress,'Dhaka, 1122, Dhaka, Bangladesh');
  assert.equal(sample.currentAddress,sample.registeredAddress);
  assert.equal(sample.previousTin,'Not Applicable');
  assert.equal(sample.certificateIssuedOn,'19 Jan 2026');
  assert.equal(sample.certificateLastUpdatedOn,'04 Jun 2026, 05:06:20 PM');
  assert.equal(sample.taxOfficePhone,'02-9588253');
  assert.equal(sample.mobileNumber,'+8801857648765');
  assert.equal(sample.emailAddress,'email@test.com');
  const fields=['taxpayerName','taxpayerStatus','tinType','tinSubtype','registeredOn','userType',
    'localTaxpayer','previousTin','taxesCircle','taxesZone','taxesRange','district',
    'country','registeredAddress','currentAddress','mobileNumber','emailAddress',
    'certificateIssuedOn','certificateLastUpdatedOn','issuingOfficer','taxOfficeAddress',
    'taxOfficePhone','lastLoginAt'];
  for(const field of fields)assert.ok(String((sample as unknown as Record<string,unknown>)[field]).trim(),field);
  assert.ok(sample.taxOfficeAddress?.includes('Purana Paltan'));
});

test('profile and e-TIN certificate fields retain the canonical source/export field map 1:1',async()=>{
  const {TAXPAYER_PROFILE_LAYOUT,TAXPAYER_PROFILE_FIELD_ORDER}=await import('../src/contracts/taxpayerProfileFieldLayout');
  const {USER1_FICTIONAL_TIN_PROFILE:sample}=await import('../src/data/user1FictionalTinProfile');
  const all=TAXPAYER_PROFILE_FIELD_ORDER.map(([key])=>key);
  const uniqueAll=Array.from(new Set(all));
  const expected=Object.keys(sample).filter(k=>k!=='source'&&k!=='sourceUpdatedAt');
  assert.equal(uniqueAll.length,24,'24 distinct source/export fields');
  assert.equal(new Set(all).size,24,'no repeated profile, date, circle, or address field');
  assert.deepEqual(uniqueAll.sort(),expected.sort(),'no source field omitted and no new unsupported field');
  assert.deepEqual(TAXPAYER_PROFILE_LAYOUT.identity.map(([key])=>key),['taxpayerName','tin']);
  assert.deepEqual(TAXPAYER_PROFILE_LAYOUT.summary.map(([key])=>key),['tinType','taxesCircle','registeredOn','lastLoginAt']);
  assert.deepEqual(TAXPAYER_PROFILE_LAYOUT.jurisdiction.map(([key])=>key),
    ['taxesZone','taxesRange','district','country']);
  const fromCertificate=['tin','taxpayerName','taxpayerStatus','previousTin',
    'registeredAddress','currentAddress','taxesCircle','taxesZone','certificateIssuedOn',
    'certificateLastUpdatedOn','issuingOfficer','taxOfficeAddress','taxOfficePhone'];
  assert.deepEqual(
    TAXPAYER_PROFILE_FIELD_ORDER.filter(row=>row[2]==='certificate').map(row=>row[0]).sort(),
    fromCertificate.sort(),'all certificate fields appear once in the combined profile');
  assert.equal(TAXPAYER_PROFILE_LAYOUT.summary[1][2],'certificate',
    'the summary tax circle is sourced from the certificate');
  assert.equal(TAXPAYER_PROFILE_LAYOUT.summary[2][2],'tin_profile',
    'registered since is a separate TIN profile field, not falsely a certificate date');
  assert.equal(TAXPAYER_PROFILE_LAYOUT.summary[3][2],'account',
    'last account login does not come from the certificate');
  assert.equal(TAXPAYER_PROFILE_LAYOUT.contact[0][2],'tin_profile');
  assert.equal(TAXPAYER_PROFILE_LAYOUT.contact[1][2],'tin_profile');
  assert.equal(TAXPAYER_PROFILE_LAYOUT.certificate[5][0],'taxOfficePhone');
  assert.equal(sample.taxesCircle,'Circle-245 (Company)');
  assert.equal(sample.taxpayerStatus,'Individual');
  assert.equal(sample.tinType,'Individual');
  assert.equal(sample.registeredAddress,sample.currentAddress,
    'identical sample address values still represent two distinct certificate fields');
});

test('M02 shared profile refuses URL-only access and never replaces missing SQL with User1 certificate',async()=>{
  const {readFileSync}=await import('node:fs');
  const screen=readFileSync('src/components/screens/User1TaxpayerProfile.tsx','utf8');
  const router=readFileSync('src/App.tsx','utf8');
  assert.match(screen,/const verified=Boolean\(session&&session\.profileId===accountId\)/);
  assert.match(screen,/const allowed=verified\|\|offlinePreview/);
  assert.match(screen,/const owner=allowed&&accountId\?getDemoUser\(accountId\):null/);
  assert.match(screen,/if\(!allowed\)\{/);
  assert.match(screen,/loadTaxpayerRegistrationProfile\(accountId\)/);
  assert.match(screen,/setRecordState\(\{owner:accountId,status:'error',profile:null\}\)/);
  assert.match(screen,/const record=verified\?current\?\.profile\?\?null:null/);
  assert.doesNotMatch(screen,/record\?\?initialReference|record:initialReference|offlineReference/);
  assert.match(router,/previewAccount && !verifiedApplicationUser \? <UnifiedTaxpayerProfilePage \/>/);
  assert.match(screen,/status==='error'/);
  assert.match(screen,/role="alert"/);
  assert.match(screen,/disabled=\{!tin\}/);
});


test('M-09 citizen display moves Tax Zone and Tax Range into summary without deleting source data',async()=>{
 const {TAXPAYER_PROFILE_DISPLAY_LAYOUT,TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER,TAXPAYER_PROFILE_FIELD_ORDER}=await import('../src/contracts/taxpayerProfileFieldLayout');
 assert.deepEqual(TAXPAYER_PROFILE_DISPLAY_LAYOUT.summary.map(([key])=>key),['tinType','taxesZone','taxesRange','taxesCircle','registeredOn','lastLoginAt']);
 const visible=TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER.map(([key])=>key);
 assert.equal(visible.length,24);
 assert.equal(new Set(visible).size,24);
 assert.deepEqual(TAXPAYER_PROFILE_FIELD_ORDER.map(([key])=>key).filter(key=>!visible.includes(key)),[]);
 assert.equal(new Set(TAXPAYER_PROFILE_FIELD_ORDER.map(([key])=>key)).size,24);
});
