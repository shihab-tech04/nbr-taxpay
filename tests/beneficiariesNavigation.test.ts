import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROUTES} from '../src/services/routeContract';
import {collectBeneficiaryPages} from '../src/services/beneficiaries';

test('Beneficiaries stays in the signed-in taxpayer shell and is absent from guest navigation',()=>{
  const navigation=readFileSync('src/components/layout/CitizenNavigation.tsx','utf8');
  const contract=readFileSync('src/components/layout/taxpayerNavContract.ts','utf8');
  const guestLinks=navigation.slice(navigation.indexOf('const guestLinks:'),navigation.indexOf('const taxpayerLinks:'));
  const accountLinks=navigation.slice(navigation.indexOf('const accountLinks:'),navigation.indexOf('const guestServiceLinks:'));
  assert.doesNotMatch(guestLinks,/\{\s*(?:id:\s*'beneficiaries',\s*)?route:\s*'beneficiaries'/);
  assert.match(accountLinks + '\n' + contract,/\{\s*(?:id:\s*'beneficiaries',\s*)?route:\s*'beneficiaries'/);
  const rail=readFileSync('src/components/layout/TaxpayerReferenceRail.tsx','utf8');
  assert.match(rail + '\n' + contract,/\{\s*(?:id:\s*'beneficiaries',\s*)?route:\s*'beneficiaries'/);
  const router=readFileSync('src\/App.tsx','utf8');
  assert.match(router,/privateTaxpayerRoute && !privateSampleGate/);
  assert.match(router,/taxpayerReference && !transactionRoute && <TaxpayerReferenceRail \/>/);
  const auth=readFileSync('src/components/screens/ManageAuthorization.tsx','utf8');
  assert.ok(auth.includes('Request authorization'));
  const beneficiary=readFileSync('src/components/screens/Beneficiaries.tsx','utf8');
  assert.ok(ROUTES.includes('manage_authorization'));
  assert.ok(ROUTES.includes('beneficiaries'));
  const policy=readFileSync('src/services/privateRoutePolicy.ts','utf8');
  assert.match(policy,/['"]beneficiaries['"]/, 'Beneficiaries must require a signed-in taxpayer session');
  const routes=readFileSync('src/services/routeContract.ts','utf8');
  assert.match(routes,/['"]beneficiaries['"]/, 'Email sign-in must be able to return to Beneficiaries');
  const page=readFileSync('src/components/screens/Beneficiaries.tsx','utf8');
  assert.doesNotMatch(page,/Sign in to manage saved beneficiaries|Sign in with your email/);
  assert.doesNotMatch(page,/canManageAuthorizations|userRole|manage_authorization|Manage taxpayer authorizations/);
  assert.doesNotMatch(page,/Saving a contact does not grant authorization|They do not grant access to tax records or authorize a payment/);
  assert.ok(page.includes('Create list'));
  assert.match(page,/const saved=await reload\(list\.id\)/, 'list creation verifies SQL readback');
  assert.match(page,/const savedPerson=saved\.people\.find\(person=>person\.list_id===id&&person\.tin===tin\)/, 'single add reads the exact saved row');
  assert.match(page,/matchesBeneficiaryClassification\(savedPerson,classification\)/, 'single add verifies the selected classification from SQL readback');
  assert.match(page,/matchesBeneficiaryClassification\(savedByTin\.get\(row\.tin\),classification\)/, 'bulk add verifies every selected classification from SQL readback');
  assert.match(page,/chosen\.some\(row=>!savedByTin\.has\(row\.tin\)\)/, 'bulk import verifies every requested TIN');
  assert.doesNotMatch(page,/beneficiaries-account-sync|For lists across devices|Sign in with email|Login with email/, 'Beneficiaries must not show an unrequested email sign-in banner');
  assert.ok(page.includes("searchPlaceholder={tr('Name or TIN','নাম বা টিআইএন')}"));
  assert.ok(page.includes('Pay Tax for Others'));
  const firstListStart=page.indexOf('!lists.length?');
  const firstListEnd=page.indexOf(':<>',firstListStart);
  const emptyListStart=page.indexOf('listPeople.length===0?');
  const emptyListEnd=page.indexOf(':filteredPeople.length===0?',emptyListStart);
  assert.ok(firstListStart>=0&&firstListEnd>firstListStart,'first-list empty state is present');
  // The empty state cannot duplicate the shared header actions.
  assert.doesNotMatch(page.slice(firstListStart,firstListEnd),/<UiButton/);
  assert.doesNotMatch(page,/\{lists\.length>0&&<div className="grid grid-cols-1/);
  assert.match(page,/Choose how to add beneficiaries/);
  assert.match(page,/Add one beneficiary/);
  assert.match(page,/Import from Excel/);
  assert.match(page,/tax-service-choice__card beneficiary-entry-choice__card/);
  assert.match(page,/beneficiary-list-picker__menu/);
  assert.match(page,/beneficiary-list-picker__edit/);
  assert.match(page,/Edit beneficiary list/);
  assert.match(page,/Delete beneficiary list\?/);
  assert.match(page,/beneficiary-list-edit__footer/);
  assert.doesNotMatch(page,/<UiSelect id="beneficiary-list"/);
  assert.ok(emptyListStart>=0&&emptyListEnd>emptyListStart,'empty selected-list state is present');
  assert.doesNotMatch(page.slice(emptyListStart,emptyListEnd),/<UiButton/);
});

test('all account-private beneficiary rows load beyond the first 1,000 in deterministic pages',async()=>{
  const rows=Array.from({length:1205},(_,i)=>({id:String(i),tin:String(i).padStart(12,'0')}));
  const ranges:Array<[number,number]>=[];
  const actual=await collectBeneficiaryPages(async(from,to)=>{
    ranges.push([from,to]);
    return rows.slice(from,to+1);
  });
  assert.deepEqual(actual,rows);
  assert.deepEqual(ranges,[[0,499],[500,999],[1000,1499]]);
  // The service must page the list table as well as the people table.
  const service=readFileSync('src/services/beneficiaries.ts','utf8');
  const load=service.slice(service.indexOf('export async function loadBeneficiaries('),service.indexOf('/** Explicit, idempotent recovery'));
  assert.match(load,/collectBeneficiaryPages<BeneficiaryList>/);
  assert.match(load,/collectBeneficiaryPages<Beneficiary>/);
  assert.match(load,/\.order\('name'\)\.order\('id'\)\.range\(from,to\)/);
  assert.deepEqual(await collectBeneficiaryPages(async()=>[]),[]);
  await assert.rejects(collectBeneficiaryPages(async()=>[],0),/page size/);
});

test('Beneficiaries uses shared controls without the retired two-card page structure',()=>{
  const page=readFileSync('src/components/screens/Beneficiaries.tsx','utf8');
  const shared=readFileSync('src/styles/taxpay-citizen.css','utf8');
  const taxpayer=readFileSync('src/styles/taxpay-taxpayer-reference.css','utf8');
  assert.match(shared,/\.taxpay-citizen-shell\s+\.taxpayer-account-center/);
  assert.match(shared,/\.taxpay-citizen-shell\s+\.taxpayer-page-heading/);
  assert.doesNotMatch(taxpayer,/\.taxpay-taxpayer-reference\s+\.taxpayer-page-heading/);
  assert.doesNotMatch(taxpayer,/\.taxpay-taxpayer-reference\s+\.taxpayer-account-(?:center|heading|panel)/);
  assert.ok(page.includes("import {UiButton,UiInput} from '../ui/Controls';"));
  assert.ok(page.includes("import {SearchableSelect} from '../ui/SearchableSelect';"));
  assert.match(page,/classificationOptions/);
  assert.doesNotMatch(page,/id="beneficiary-relationship"/);
  assert.match(page,/<SearchableSelect id="beneficiary-edit-tag"/);
  assert.match(page,/<TaxpayerPageHeading/);
  assert.doesNotMatch(page,/taxpayer-account-center|taxpayer-account-panel/);
  // One column definition supplies semantic desktop columns and accessible
  // mobile cards, without duplicating business logic or losing actions.
  assert.match(page,/taxpayer-transaction-list beneficiary-directory/);
  assert.match(page,/<TaxPayDataGrid variant="tabular"/);
  assert.match(page,/beneficiary-directory__tabular-row/);
  assert.match(page,/mobileTestId="beneficiary-directory-mobile"/);
  assert.match(page,/renderMobileCard=\{person=>/);
  assert.match(page,/<TaxPayOfficeRegisterToolbar/);
  assert.match(page,/searchLabel=\{tr\('Search this list'/);
  assert.match(page,/Select all visible beneficiaries/);
  assert.doesNotMatch(page,/beneficiary-directory hidden md:block|beneficiary-directory__mobile md:hidden/);
  assert.match(shared,/\.beneficiary-directory__actions/);
  assert.doesNotMatch(page,/taxpay-auth-(?:primary|outline)/);
  assert.doesNotMatch(taxpayer,/--reference-primary-active/);
});

test('saved-beneficiary payment action uses shared controls outside the account-only authorization shell',()=>{
  const picker=readFileSync('src/components/screens/SavedBeneficiaryPicker.tsx','utf8');
  const authorization=readFileSync('src/components/screens/ManageAuthorization.tsx','utf8');
  const taxpayer=readFileSync('src/styles/taxpay-taxpayer-reference.css','utf8');
  assert.match(picker,/import\s+\{\s*UiButton\s*\}\s+from\s+'\.\.\/ui\/Controls'/);
  assert.match(picker,/<UiButton[^>]*variant="outline"/);
  assert.doesNotMatch(picker,/taxpay-auth-outline/);
  assert.match(authorization,/className="taxpay-auth-outline"/);
  assert.match(taxpayer,/\.taxpay-taxpayer-reference\s+\.taxpay-auth-outline/);
});
