import type {ReactNode} from 'react';
import {TaxPayDataGrid,type TaxPayTablePaginationProps,type TaxPayRecordToolbarProps} from './TaxPayDataTable';
import {compactRecordItems} from './compactRecordItems';
import {maskTransactionName,maskTransactionTin,transactionMoreLabel} from '../../services/transactionTableSummary';

export type TransactionParty={name:string;tin?:string|null;secondary?:string};
export function TransactionSummaryCell({values,secondary,reference,language}:{values:readonly string[];secondary?:string;reference?:string;language:'en'|'bn'}){
  const {visible,hiddenCount}=compactRecordItems(values);
  return <div className="min-w-0 space-y-0.5 break-words">
    {visible.length>0&&<p className="font-semibold text-taxpay-text" data-testid="transaction-primary">{visible[0]}</p>}
    {secondary&&secondary!==visible[0]&&<p className="text-sm text-taxpay-muted">{secondary}</p>}
    {hiddenCount>0&&<p className="text-sm font-semibold text-taxpay-primary" data-testid="transaction-more">{transactionMoreLabel(hiddenCount,language)}</p>}
    {reference&&<p className="text-sm text-taxpay-muted truncate block max-w-full" title={reference} data-testid="transaction-reference">{reference}</p>}
  </div>;
}
export function TransactionDateAyCell({assessmentYear,dateTime}:{assessmentYear:ReactNode;dateTime?:ReactNode}){
  return <div className="min-w-0 space-y-0.5">
    <p className="font-semibold text-taxpay-text whitespace-nowrap" data-testid="transaction-ay">{assessmentYear}</p>
    {dateTime&&<p className="text-sm text-taxpay-muted whitespace-nowrap" data-testid="transaction-datetime">{dateTime}</p>}
  </div>;
}
export function TransactionPartyCell({parties,language,emptyLabel}:{parties:readonly TransactionParty[];language:'en'|'bn';emptyLabel?:string}){
  const {visible,hiddenCount}=compactRecordItems(parties);
  const first=visible[0];
  if(!first)return <p className="text-sm text-taxpay-muted">{emptyLabel??(language==='bn'?'তথ্য নেই':'Not recorded')}</p>;
  const identifier=maskTransactionTin(first.tin);
  return <div className="min-w-0 space-y-0.5 break-words">
    <p className="font-normal text-taxpay-text" data-testid="transaction-party-primary">{maskTransactionName(first.name)}</p>
    {identifier&&<p className="text-sm tabular-nums text-taxpay-muted">{identifier}</p>}
    {first.secondary&&first.secondary!==identifier&&<p className="text-sm text-taxpay-muted">{first.secondary}</p>}
    {hiddenCount>0&&<p className="text-sm font-semibold text-taxpay-primary" data-testid="transaction-more">{transactionMoreLabel(hiddenCount,language)}</p>}
  </div>;
}

type Cells<Row>={head:(row:Row)=>ReactNode;date:(row:Row)=>ReactNode;by:(row:Row)=>ReactNode;for:(row:Row)=>ReactNode;status:(row:Row)=>ReactNode;amount:(row:Row)=>ReactNode};
export function TaxPayTransactionGrid<Row>({language,rows,getRowKey,onViewRow,cells,ariaLabel,testId,mobileTestId,pagination,getRowClassName,toolbar,emptyLabel}:{
  language:'en'|'bn';rows:readonly Row[];getRowKey:(row:Row)=>string;onViewRow:(row:Row)=>void;
  cells:Cells<Row>;ariaLabel:string;testId?:string;mobileTestId?:string;pagination?:TaxPayTablePaginationProps;
  getRowClassName?:(row:Row)=>string;toolbar?:TaxPayRecordToolbarProps;emptyLabel?:string;
}){
  const tr=(en:string,bn:string)=>language==='bn'?bn:en;
  return <TaxPayDataGrid variant="tabular" language={language} rows={rows} getRowKey={getRowKey}
    ariaLabel={ariaLabel} testId={testId} mobileTestId={mobileTestId} pagination={pagination} toolbar={toolbar} emptyLabel={emptyLabel}
    onViewRow={onViewRow} getRowClassName={getRowClassName} className="taxpay-universal-transaction-table"
    columns={[
      {key:'payment',header:tr('Payment head','পেমেন্ট খাত'),renderCell:cells.head,cellClassName:'min-w-0'},
      {key:'date',header:tr('Date & time / AY','তারিখ ও সময় / করবর্ষ'),renderCell:cells.date,cellClassName:'min-w-0'},
      {key:'paid-by',header:tr('Facilitated by','সহায়তাকারী'),renderCell:cells.by,cellClassName:'min-w-0'},
      {key:'paid-for',header:tr('Facilitated for','যার জন্য পরিশোধ'),renderCell:cells.for,cellClassName:'min-w-0'},
      {key:'status',header:tr('Status','অবস্থা'),renderCell:cells.status,cellClassName:'min-w-0'},
      {key:'amount',header:tr('Amount (৳)','পরিমাণ (৳)'),renderCell:(row)=><div className="taxpay-transaction-amount">
        <div className="taxpay-transaction-amount__value">{cells.amount(row)}</div>
      </div>,headerClassName:'text-right',cellClassName:'min-w-0 text-right tabular-nums'}
    ]}/>;
}
