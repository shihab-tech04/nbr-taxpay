import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read=(path:string)=>readFileSync(path,'utf8');

test('one shared table stylesheet and React layout primitives own the table visual contract',()=>{
  const css=read('src/styles/taxpay-unified-table.css');
  const component=read('src/components/ui/TaxPayDataTable.tsx');
  const entry=read('src/index.css');
  assert.doesNotMatch(entry, /@import ['"]\.\/styles\/taxpay-unified-table\.css['"]/, 'Public startup must not fetch account-only table styles');
  assert.match(read('src/components/ui/TaxPayDataTable.tsx'),/import ['"]\.\.\/\.\.\/styles\/taxpay-unified-table\.css['"]/, 'All record grids own the shared stylesheet when mounted');
  assert.match(read('src/components/screens/Beneficiaries.tsx'),/import ['"]\.\.\/\.\.\/styles\/taxpay-unified-table\.css['"]/, 'Beneficiary route independently owns its table stylesheet');
  for(const key of ['--taxpay-table-border','--taxpay-table-heading','--taxpay-table-stripe',
    '--taxpay-table-hover','--taxpay-table-row-height','taxpay-table-toolbar',
    'taxpay-mobile-table-card','taxpay-table-state','prefers-reduced-motion'])
    assert.ok(css.includes(key),key);
  assert.match(component,/variant==='tabular'\?<TaxPayTableViewport/, 'tabular grids must provide the shared desktop overflow viewport');
  assert.match(css,/\.taxpay-mobile-table-cards\[class~="md:hidden"\] \{display:none;\}/,
    "desktop hides mobile cards in citizen and officer shells");
  for(const name of ['TaxPayTablePanel','TaxPayTableToolbar','TaxPayTableViewport',
    'TaxPayMobileTableCards','TaxPayMobileTableCard','TaxPayTableState'])
    assert.ok(component.includes('function '+name),name);
});

test('every record table uses the same presentation contract without deleting its content or actions',()=>{
  const recordScreens=[
    'PaymentHistory','AccountBeneficiaryHistory','EventBasedTaxLedger','TaxpayerDashboard',
    'TravelTax','DemoServiceRecordsPanel','AuthenticatedDashboardPosition',
    'User1DemoExperience',
  ];
  for(const screen of recordScreens){
    const source=screen==='TravelTax'
      ? read('src/components/screens/TravelTax.tsx')+'\n'+read('src/components/screens/travel-tax/TravelTaxReviewTables.tsx')
      : read('src/components/screens/'+screen+'.tsx');
    assert.match(source,/taxpay-unified-table|TaxPayDataGrid|TaxPayTransactionGrid/,screen);
    // The column-driven tabular variant owns the viewport centrally.
    assert.match(source,/taxpay-table-viewport|TaxPayTableViewport|<TaxPayDataGrid variant="tabular"|<TaxPayTransactionGrid/,screen+' needs controlled horizontal scrolling');
  }
  const beneficiary=read('src/components/screens/Beneficiaries.tsx');
  assert.match(beneficiary,/TaxPayTablePanel/);
  assert.match(beneficiary,/beneficiary-directory__filters taxpay-table-filters/);
  assert.match(beneficiary,/taxpay-unified-table w-full text-sm/);
  assert.match(beneficiary,/Pay Tax for Others/);
  assert.match(beneficiary,/Select all/);
  const ledger=read('src/components/screens/EventBasedTaxLedger.tsx');
  assert.match(ledger,/'event-ledger-table'/);
  assert.match(ledger,/taxpay-table-tabs/);
});

test('mobile record cards keep the original actions and responsive contract',()=>{
  for(const screen of ['PaymentHistory','AccountBeneficiaryHistory','EventBasedTaxLedger',
    'TaxpayerDashboard','DemoServiceRecordsPanel']){
    const source=read('src/components/screens/'+screen+'.tsx');
    assert.match(source,/taxpay-mobile-table-card|TaxPayMobileTableCard|renderMobileCard=|TaxPayTransactionGrid/,screen);
    assert.match(source,/md:hidden|renderMobileCard=|TaxPayTransactionGrid/,screen);
  }
  const beneficiary=read('src/components/screens/Beneficiaries.tsx');
  assert.match(beneficiary,/beneficiary-directory__tabular-row/);
  assert.match(beneficiary,/renderMobileCard=\{person=>/);
  assert.match(beneficiary,/beneficiary-directory__actions/);
  const payment=read('src/components/screens/AccountBeneficiaryHistory.tsx');
  assert.match(payment,/getAccountStoryPayments/);
  assert.match(payment,/ReceiptView/);
});

test('official receipt and certificate print tables remain outside generic table redesign',()=>{
  for(const path of ['src/components/common/PaymentCertificateDocument.tsx','src/components/common/UnreconciledPaymentDetails.tsx','src/components/screens/CertificatesView.tsx']){
    const source=read(path);
    assert.match(source,/receipt-view__financial-table|payment-certificate-document__table/);
    assert.doesNotMatch(source,/taxpay-unified-table/);
  }
});

test('payer history displays and searches the original receipt and certificate references',()=>{
 const history=read('src/components/screens/AccountBeneficiaryHistory.tsx');
 const references=read('src/services/accountBeneficiaryHistoryReferences.ts');
 const receipt=read('src/components/common/ReceiptView.tsx');
 for(const expression of ['accountBeneficiaryPaymentReferences(row)','displayAccountBeneficiaryPaymentReference(selected)'])
   assert.ok(history.includes(expression),expression);
 for(const expression of ['entry.receipt.challanNo','SK-PC-'])
   assert.ok(references.includes(expression),expression);
 const exportEngine=read('src/services/universalCertificateExport.ts');
 for(const expression of ['canViewCertificate','downloadUniversalCertificate(receipt,paperRef.current)'])
   assert.ok(receipt.includes(expression),expression);
 assert.ok(exportEngine.includes('export async function printUniversalCertificate'), 'printUniversalCertificate');
});

test('ledger, Activity and Beneficiaries share one column-driven data renderer with preserved actions',()=>{
  const component=read('src/components/ui/TaxPayDataTable.tsx');
  assert.ok(component.includes('export function TaxPayDataGrid<Row>'));
  assert.ok(component.includes('columns.map(column=>'));
  assert.ok(component.includes('rows.map(row=>'));
  for(const screen of ['EventBasedTaxLedger','User1DemoExperience','Beneficiaries']){
    const source=read('src/components/screens/'+screen+'.tsx');
    assert.match(source,/<TaxPay(?:DataGrid|TransactionGrid)/,screen);
    assert.match(source,/columns=\{\[|cells=\{\{|cells=\{transactionCells\}/,screen);
    assert.ok(source.includes('getRowKey='),screen);
  }
  const beneficiaries=read('src/components/screens/Beneficiaries.tsx');
  for(const action of ['payWith([person])','openPersonEditor(person)','requestDeletePerson(editPerson)'])assert.ok(beneficiaries.includes(action),action);
  assert.match(read('src/components/screens/EventBasedTaxLedger.tsx'),/onViewRow=\{setSelected\}/);
  assert.match(read('src/components/ui/TaxPayTransactionGrid.tsx'),/<TaxPayDataGrid variant="tabular"/);
});

test('actual signed-in payment paths use shared semantic desktop tables and complete mobile field cards',()=>{
 const switcher=read('src/components/screens/AuthenticatedHistorySwitch.tsx');
 const history=read('src/components/screens/AccountReviewHistory.tsx');
 const activity=read('src/components/screens/DemoPaymentActivity.tsx');
 const shared=read('src/components/ui/TaxPayDataTable.tsx');
 const css=read('src/styles/taxpay-unified-table.css');
 assert.match(switcher,/AccountReviewHistory/);
 assert.match(switcher,/DemoPaymentActivity/);
 for(const [name,source] of [['owner',history],['linked',activity]] as const){
   assert.match(source,/<TaxPayTransactionGrid/,name);
   assert.match(source,/<TaxPayOfficeRegisterToolbar/,name);
   assert.match(source,/<TaxPayOfficeRegisterFilters/,name);
   assert.match(source,/<TaxPayOfficeRegisterFooter/,name);
   assert.match(source,/mobileTestId=/,name);
   assert.match(source,/getRowKey=/,name);
   assert.match(shared,/type="search"/,name);
 }
 assert.match(shared,/export function TaxPayTableControls/, 'shared table module owns TaxPayTableControls');
 assert.match(shared,/export function TaxPayTableCounter/, 'shared table module owns TaxPayTableCounter');
 assert.match(activity,/onViewRow=\{setSelectedPayment\}/);
 assert.match(activity,/tx\.allocations\.map/);
 assert.match(activity,/tx\.events\.map/);
 assert.match(history,/\.eq\('owner_uid',ownerUid\)/);
 assert.match(history,/formattedReviewAmount\(row\.amount_minor,language\)/);
 assert.match(shared,/renderMobileCard \? renderMobileCard\(row\) : <dl/);
 assert.match(css,/\.taxpay-mobile-table-card__field dd/);
});


test('Convay shared structure keeps semantic record rows, mobile views, controlled page navigation and all table states',()=>{
  const source=read('src/components/ui/TaxPayDataTable.tsx');
  const css=read('src/styles/taxpay-unified-table.css');
  assert.match(source,/role="table"/);
  assert.match(source,/role="columnheader"/);
  assert.match(source,/role="row" data-selected=/);
  assert.match(source,/role="cell"/);
  assert.match(source,/export function TaxPayTablePagination/);
  assert.match(source,/onPageChange\(current[+-]1\)/);
  assert.match(source,/rows\.length===0&&emptyLabel/);
  assert.match(source,/loading\?<TaxPayTableState/);
  assert.match(source,/error\?<TaxPayTableState/);
  assert.match(css,/\.taxpay-table-pagination__controls/);
  assert.match(css,/\.taxpay-record-list__cell/);
  assert.match(read('src/components/screens/User1DemoExperience.tsx'),/pagination=\{\{page:currentHistoryPage/);
});


test('every signed-in payment history uses visible Convay column hierarchy, not only user1',()=>{
 const story=read('src/components/screens/User1DemoExperience.tsx');
 const bound=read('src/components/screens/DemoPaymentActivity.tsx');
 const review=read('src/components/screens/AccountReviewHistory.tsx');
 const css=read('src/styles/taxpay-unified-table.css');
 const grid=read('src/components/ui/TaxPayTransactionGrid.tsx');
 for(const source of [story,bound,review])assert.match(source,/<TaxPayTransactionGrid/);
 const keys=[...grid.matchAll(/\{key:'([^']+)'/g)].map(m=>m[1]);
 assert.deepEqual(keys,['payment','date','paid-by','paid-for','status','amount']);
 assert.match(grid,/onViewRow=\{onViewRow\}/);
 assert.match(grid,/className="taxpay-universal-transaction-table"/);
 assert.match(bound,/tx\.allocations\.map/);
 assert.match(bound,/onViewRow=\{setSelectedPayment\}/);
 assert.match(css,/table\.taxpay-convay-signed-in-table thead th/);
 assert.match(css,/table\.taxpay-convay-signed-in-table tbody td/);
 assert.match(css,/table\.taxpay-convay-signed-in-table tbody tr:hover/);
});


test('legacy list styling cannot override the shared desktop mobile-card visibility boundary',()=>{
 const css=read('src/styles/taxpay-unified-table.css');
 for(const selector of ['.taxpay-taxpayer-reference .beneficiary-directory__table > ul','.taxpay-taxpayer-reference .taxpayer-transaction-list > ul']){
  assert.ok(css.includes(selector+':not(.taxpay-mobile-table-cards) { display: grid; }'));
  const declaration=css.split(selector+' {')[1]?.split('}')[0]??'';
  assert.doesNotMatch(declaration,/display\s*:/,'responsive mobile cards must retain the shared visibility rule');
 }
});
