import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const source=(file:string)=>readFileSync(file,'utf8');
test('screenshots: ledger, transactions and beneficiaries use shared table components',()=>{
 const shared=source('src/components/ui/TaxPayDataTable.tsx');
 assert.match(shared,/function TaxPayUnifiedTable/);
 assert.match(shared,/function TaxPayRecordList/);
 assert.match(shared,/function TaxPayDataGrid/);
 const ledger=source('src/components/screens/EventBasedTaxLedger.tsx');
 const activity=source('src/components/screens/User1DemoExperience.tsx');
 const beneficiaries=source('src/components/screens/Beneficiaries.tsx');
 assert.match(ledger,/<TaxPayTransactionGrid/);
 assert.ok(ledger.includes("'event-ledger-table'"));
 assert.match(activity,/<TaxPayTransactionGrid/);
 assert.match(activity,/testId="taxpayer-transaction-table"/);
 assert.match(activity,/mobileTestId="taxpayer-transaction-mobile-cards"/);
 assert.match(beneficiaries,/<TaxPayDataGrid variant="tabular"/);
 assert.match(beneficiaries,/mobileTestId="beneficiary-directory-mobile"/);
 assert.match(activity,/setSelected\(item\)/);
 assert.match(beneficiaries,/openPersonEditor\(person\)/);
 assert.match(beneficiaries,/payWith\(\[person\]\)/);
 assert.match(beneficiaries,/requestDeletePerson\(editPerson\)/);
 assert.match(beneficiaries,/selectedIds\.includes\(person\.id\)/);
});
test('desktop table markup is semantic, and all existing record tables use the same component',()=>{
 const names=["AccountBeneficiaryHistory","AuthenticatedDashboardPosition","Beneficiaries","DemoServiceRecordsPanel","EventBasedTaxLedger","PaymentHistory","TaxpayerDashboard","TravelTax","User1DemoExperience"];
 for(const name of names){
  const s=name==="TravelTax"
    ? source('src/components/screens/TravelTax.tsx')+'\n'+source('src/components/screens/travel-tax/TravelTaxReviewTables.tsx')
    : source('src/components/screens/'+name+'.tsx');
  assert.doesNotMatch(s,/<table\\b[^>]*taxpay-unified-table/);
  if(["EventBasedTaxLedger","PaymentHistory","AccountBeneficiaryHistory","Beneficiaries","User1DemoExperience","TaxpayerDashboard","DemoServiceRecordsPanel"].includes(name))
    assert.match(s,/<TaxPay(?:DataGrid|TransactionGrid)/,name+" should define columns through the shared data grid");
  else assert.match(s,/<TaxPayUnifiedTable/);
 }
});
test('one stylesheet owns density, columns, zebra rows and mobile card breakpoint',()=>{
 const css=source('src/styles/taxpay-unified-table.css');
 for(const key of ['taxpay-record-list__columns','taxpay-record-list__row','data-record-layout="payments"','data-record-layout="beneficiaries"','max-width:800px','taxpay-table-header-height'])assert.ok(css.includes(key),key);
});
