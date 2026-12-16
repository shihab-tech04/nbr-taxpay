import '../../styles/taxpay-unified-table.css';
import {type ComponentPropsWithoutRef,type ReactNode,useState} from 'react';
import {compactRecordItems} from './compactRecordItems';
import {ChevronLeft,ChevronRight,Download,Filter,Search,X} from 'lucide-react';
import {UiSelect} from './Controls';

/** Shared Korbritto table primitives.
 * One unified table + search + icon-only filter + icon-only download + page
 * structure for every taxpayer and public record register.
 * Never wrap receipt/certificate print tables in these components.
 */
type DivProps=ComponentPropsWithoutRef<'div'>;
const merge=(base:string,rest:string|undefined)=>rest?`${base} ${rest}`:base;

export function TaxPayTablePanel({className,...rest}:DivProps) {
  return <div {...rest} className={merge('taxpay-data-table',className)}/>;
}
export function TaxPayTableToolbar({className,...rest}:DivProps) {
  return <div {...rest} className={merge('taxpay-table-toolbar',className)}/>;
}
export function TaxPayTableViewport({className,...rest}:DivProps) {
  return <div {...rest} className={merge('taxpay-table-viewport',className)}/>;
}
export function TaxPayMobileTableCards({className,...rest}:DivProps) {
  return <div {...rest} className={merge('taxpay-mobile-table-cards',className)}/>;
}
export function TaxPayMobileTableCard({className,...rest}:ComponentPropsWithoutRef<'article'>) {
  return <article {...rest} className={merge('taxpay-mobile-table-card',className)}/>;
}
/** A single filter container used by ledger, activity, and beneficiary grids. */
export function TaxPayTableControls({className,...rest}:DivProps) {
  return <div {...rest} className={merge('taxpay-table-controls',className)}/>;
}

/** Icon-only Filter disclosure button; callers retain filter and query ownership. */
export function TaxPayTableFilterToggle({expanded,onToggle,label,activeCount=0,testId}:{
  expanded:boolean;onToggle:()=>void;label:string;activeCount?:number;testId?:string;
}) {
  const hasActive=activeCount>0;
  const tooltip=hasActive?`${label} (${activeCount})`:label;
  return <button type="button" className="taxpay-office-filter-toggle taxpay-office-icon-btn" onClick={onToggle}
    aria-expanded={expanded} aria-label={label} aria-description={hasActive?tooltip:undefined} title={tooltip}
    data-testid={testId??'taxpay-table-filter-btn'}
    data-has-active-filters={hasActive?'true':undefined}
    data-active-filter-count={hasActive?String(activeCount):undefined}>
    <Filter size={18} aria-hidden="true"/>
    <span className="sr-only">{label}</span>
    {hasActive&&<span className="taxpay-office-icon-btn__dot" aria-hidden="true"/>}
  </button>;
}

/** Icon-only Download button for CSV / table export. */
export function TaxPayTableDownloadButton({onClick,label,disabled=false,testId}:{
  onClick:()=>void;label:string;disabled?:boolean;testId?:string;
}) {
  return <button type="button" className="taxpay-office-download-btn taxpay-office-icon-btn" onClick={onClick}
    disabled={disabled} aria-label={label} title={label}
    data-testid={testId??'taxpay-table-download-btn'}>
    <Download size={18} aria-hidden="true"/>
    <span className="sr-only">{label}</span>
  </button>;
}

/** Reusable Assessment Year filter field rendered inside TaxPayOfficeRegisterFilters. */
export function TaxPayAssessmentYearFilter({
  value,
  options,
  onChange,
  language='en',
  includeAll=true,
  allValue='all',
  id,
  label,
  ariaLabel,
}:{
  value:string;
  options:readonly string[];
  onChange:(year:string)=>void;
  language?:'en'|'bn';
  includeAll?:boolean;
  allValue?:string;
  id?:string;
  label?:string;
  ariaLabel?:string;
}) {
  const bn=language==='bn';
  const fieldLabel=label??(bn?'করবর্ষ':'Assessment year');
  const selectAriaLabel=ariaLabel??fieldLabel;
  const allLabel=bn?'সব করবর্ষ':'All years';
  const unknownLabel=bn?'অজ্ঞাত করবর্ষ':'Unknown assessment year';
  const normalizedOptions=options.filter(item=>item!==allValue);
  return <label className="taxpayer-transaction-filter" htmlFor={id}>
    <span>{fieldLabel}</span>
    <UiSelect id={id} className="text-sm" aria-label={selectAriaLabel} value={value} onChange={event=>onChange(event.target.value)}>
      {includeAll&&<option value={allValue}>{allLabel}</option>}
      {normalizedOptions.map(item=><option key={item} value={item}>
        {item==='—'?unknownLabel:item}
      </option>)}
    </UiSelect>
  </label>;
}

export type TaxPayActiveFilter = {key:string;label:string;onRemove:()=>void;accessibleLabel?:string};
export function TaxPayActiveFilterChips({filters,clearLabel,onClear,language='en'}:{
  filters:readonly TaxPayActiveFilter[];clearLabel:string;onClear:()=>void;language?:'en'|'bn';
}) {
  if(!filters.length)return null;
  const bn=language==='bn';
  const clearSearch=bn?'অনুসন্ধান মুছুন':'Clear search';
  const chipLabel=(filter:TaxPayActiveFilter)=>{
    const remove=(bn?'ফিল্টার সরান: ':'Remove filter: ')+filter.label;
    const label=filter.accessibleLabel??(filter.key==='search'?clearSearch:remove);
    return label===clearLabel?remove:label;
  };
  return <div className="taxpay-office-active-filters" aria-label={bn?'সক্রিয় টেবিল ফিল্টার':'Active table filters'}>
    <div className="taxpay-office-active-filters__chips">{filters.map(filter=>
      <button type="button" key={filter.key} className="taxpay-office-active-filters__chip"
        aria-label={chipLabel(filter)}
        onClick={filter.onRemove}>
        <span>{filter.label}</span><X size={13} aria-hidden="true"/>
      </button>
    )}</div>
    <button type="button" className="taxpay-office-active-filters__clear" onClick={onClear}>{clearLabel}</button>
  </div>;
}

/** One unified register header used by every taxpayer record page:
 *  Title (+ quiet record count) on the left; Searchbox + icon-only Filter + icon-only Download on the right.
 *  Assessment year and all other filters live inside the collapsible TaxPayOfficeRegisterFilters panel.
 */
export function TaxPayOfficeRegisterToolbar({
  title,description,count,total,countLabel,searchValue,searchLabel,searchPlaceholder,
  onSearchChange,filtersOpen,onToggleFilters,filterLabel,activeFilterCount,
  onDownload,downloadLabel,downloadDisabled,downloadTestId,
  actions,id,testId,language='en'
}:{
  title:string;description?:string;count:number;total?:number;countLabel:string;
  searchValue?:string;searchLabel?:string;searchPlaceholder?:string;
  onSearchChange?:(value:string)=>void;
  filtersOpen?:boolean;onToggleFilters?:()=>void;filterLabel?:string;activeFilterCount?:number;
  onDownload?:()=>void;downloadLabel?:string;downloadDisabled?:boolean;downloadTestId?:string;
  actions?:ReactNode;id?:string;testId?:string;language?:'en'|'bn';
}){
  const bn=language==='bn';
  const defaultSearch=bn?'খুঁজুন':'Search';
  const defaultPlaceholder=bn?'খুঁজুন…':'Search…';
  const defaultFilter=bn?'ফিল্টার':'Filter';
  const defaultDownload=bn?'CSV ডাউনলোড':'Download CSV';
  return <header className="taxpay-office-register__toolbar" data-testid={testId??"taxpay-office-register-toolbar"}>
    <div className="taxpay-office-register__identity">
      <div className="taxpay-office-register__title-row">
        <h2 id={id} className="taxpay-office-register__title text-taxpay-text">{title}</h2>
        <span className="taxpay-office-register__count" role="status" aria-live="polite">
          {count}{total!==undefined&&total!==count?' / '+total:''} {countLabel}
        </span>
      </div>
    </div>
    <div className="taxpay-office-register__actions">
      {onSearchChange&&<label className="taxpay-office-register__search" title={searchLabel??defaultSearch}>
        <span className="taxpay-office-register__search-label">{searchLabel??defaultSearch}</span>
        <span className="taxpay-record-toolbar__search" title={searchPlaceholder??searchLabel??defaultSearch}>
          <Search size={16} aria-hidden="true"/>
          <input type="search" value={searchValue??''} onChange={event=>onSearchChange(event.target.value)}
            aria-label={searchLabel??defaultSearch} title={searchPlaceholder??searchLabel??defaultSearch}
            placeholder={searchPlaceholder??defaultPlaceholder}/>
        </span>
      </label>}
      {(onToggleFilters||onDownload)&&<div className="taxpay-office-register__icon-actions">
        {onToggleFilters&&<TaxPayTableFilterToggle expanded={Boolean(filtersOpen)}
          onToggle={onToggleFilters} label={filterLabel??defaultFilter} activeCount={activeFilterCount}/>}
        {onDownload&&<TaxPayTableDownloadButton onClick={onDownload}
          label={downloadLabel??defaultDownload} disabled={Boolean(downloadDisabled)} testId={downloadTestId}/>}
      </div>}
      {actions}
    </div>
  </header>;
}
export function TaxPayOfficeRegisterFilters({open,children,className,id,testId,ariaLabel}:{
  open:boolean;children:ReactNode;className?:string;id?:string;testId?:string;ariaLabel?:string;
}){
  if(!open)return null;
  return <TaxPayTableControls id={id} data-testid={testId} role={ariaLabel?'region':undefined} aria-label={ariaLabel} className={merge('taxpay-office-register__filters',className)}>{children}</TaxPayTableControls>;
}
export function TaxPayOfficeRegisterFooter({shown,total,labels}:{
  shown:number;total:number;labels?:{showing:string;of:string;records:string};
}){
  const text={showing:'Showing',of:'of',records:'records',...labels};
  return <footer className="taxpay-office-register__footer" role="status" aria-live="polite">
    {text.showing} {shown===0?'0':'1–'+shown} {text.of} {total} {text.records}
  </footer>;
}

/** One complete unified table + search + collapsible filter + active chips + body + pagination container. */
export interface TaxPayUnifiedTableSectionProps {
  id?: string;
  testId?: string;
  toolbarTestId?: string;
  filtersTestId?: string;
  className?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  language?: 'en' | 'bn';
  title: string;
  description?: string;
  count: number;
  total?: number;
  countLabel: string;
  searchValue?: string;
  searchLabel?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  filtersOpen?: boolean;
  onToggleFilters?: () => void;
  filterLabel?: string;
  activeFilterCount?: number;
  filters?: ReactNode;
  filtersClassName?: string;
  activeFilters?: readonly TaxPayActiveFilter[];
  clearFiltersLabel?: string;
  onClearFilters?: () => void;
  onDownload?: () => void;
  downloadLabel?: string;
  downloadDisabled?: boolean;
  downloadTestId?: string;
  toolbarActions?: ReactNode;
  beforeBody?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

export function TaxPayUnifiedTableSection({
  id,
  testId,
  toolbarTestId,
  filtersTestId,
  className,
  ariaLabel,
  ariaLabelledBy,
  language='en',
  title,
  description,
  count,
  total,
  countLabel,
  searchValue,
  searchLabel,
  searchPlaceholder,
  onSearchChange,
  filtersOpen,
  onToggleFilters,
  filterLabel,
  activeFilterCount,
  filters,
  filtersClassName,
  activeFilters,
  clearFiltersLabel,
  onClearFilters,
  onDownload,
  downloadLabel,
  downloadDisabled,
  downloadTestId,
  toolbarActions,
  beforeBody,
  children,
  footer,
}: TaxPayUnifiedTableSectionProps) {
  const [internalFiltersOpen, setInternalFiltersOpen] = useState(false);
  const isFiltersControlled = filtersOpen !== undefined && onToggleFilters !== undefined;
  const resolvedFiltersOpen = isFiltersControlled ? filtersOpen : internalFiltersOpen;
  const handleToggleFilters = filters
    ? (isFiltersControlled ? onToggleFilters : () => setInternalFiltersOpen(open => !open))
    : onToggleFilters;

  return <section
    className={merge('taxpayer-records-panel taxpay-office-register-frame', className)}
    data-testid={testId}
    aria-label={ariaLabelledBy ? undefined : (ariaLabel ?? title)}
    aria-labelledby={ariaLabelledBy ?? id}
  >
    <TaxPayOfficeRegisterToolbar
      id={id}
      testId={toolbarTestId}
      language={language}
      title={title}
      description={description}
      count={count}
      total={total}
      countLabel={countLabel}
      searchValue={searchValue}
      searchLabel={searchLabel}
      searchPlaceholder={searchPlaceholder}
      onSearchChange={onSearchChange}
      filtersOpen={resolvedFiltersOpen}
      onToggleFilters={handleToggleFilters}
      filterLabel={filterLabel}
      activeFilterCount={activeFilterCount}
      onDownload={onDownload}
      downloadLabel={downloadLabel}
      downloadDisabled={downloadDisabled}
      downloadTestId={downloadTestId}
      actions={toolbarActions}
    />
    {filters && <TaxPayOfficeRegisterFilters
      open={Boolean(resolvedFiltersOpen)}
      className={merge('taxpay-record-page-filters', filtersClassName)}
      testId={filtersTestId}
    >{filters}</TaxPayOfficeRegisterFilters>}
    {activeFilters && activeFilters.length > 0 && onClearFilters && <TaxPayActiveFilterChips
      language={language}
      filters={activeFilters}
      clearLabel={clearFiltersLabel ?? (language === 'bn' ? 'সব ফিল্টার মুছুন' : 'Clear all')}
      onClear={onClearFilters}
    />}
    {beforeBody}
    {children}
    {footer}
  </section>;
}

/** Count presentation is centralized; caller owns filtering and totals. */
export function TaxPayTableCounter({shown,total,label}:{shown:number;total?:number;label:string}) {
  return <p className="taxpay-table-count" role="status" aria-live="polite">{label}: {shown}{total!==undefined&&<span className="taxpay-table-count__total">/ {total}</span>}</p>;
}
/** Unified record toolbar used by TaxPayDataGrid callers (such as DemoServiceRecordsPanel). */
export type TaxPayRecordToolbarProps = {
  title: string;
  count: number;
  total: number;
  countLabel: string;
  search: string;
  searchLabel: string;
  searchPlaceholder: string;
  onSearchChange: (value:string)=>void;
  filters?: ReactNode;
  activeFilterCount?: number;
  onDownload?: ()=>void;
  downloadLabel?: string;
  downloadDisabled?: boolean;
  actions?: ReactNode;
  language?: 'en' | 'bn';
};
export function TaxPayRecordToolbar({
  title,count,total,countLabel,search,searchLabel,searchPlaceholder,onSearchChange,
  filters,activeFilterCount,onDownload,downloadLabel,downloadDisabled,actions,language='en'
}:TaxPayRecordToolbarProps) {
  const [filtersOpen,setFiltersOpen]=useState(false);
  return <div className="taxpay-office-register-frame">
    <TaxPayOfficeRegisterToolbar
      language={language}
      title={title}
      count={count}
      total={total}
      countLabel={countLabel}
      searchValue={search}
      searchLabel={searchLabel}
      searchPlaceholder={searchPlaceholder}
      onSearchChange={onSearchChange}
      filtersOpen={filtersOpen}
      onToggleFilters={filters?()=>setFiltersOpen(open=>!open):undefined}
      activeFilterCount={activeFilterCount}
      onDownload={onDownload}
      downloadLabel={downloadLabel}
      downloadDisabled={downloadDisabled}
      actions={actions}
    />
    {filters&&<TaxPayOfficeRegisterFilters open={filtersOpen} className="taxpay-record-page-filters">
      {filters}
    </TaxPayOfficeRegisterFilters>}
  </div>;
}


/** Controlled pagination, matching Convay's shared page/total/per-page contract.
 * Data owners pass the current page of rows; this control never silently truncates records.
 */
export type TaxPayTablePaginationProps = {
  page: number;
  perPage: number;
  total: number;
  onPageChange: (page:number)=>void;
  /** Opt-in for registers whose approved footer remains visible on empty/single pages. */
  alwaysShow?: boolean;
  pageSizes?: readonly number[];
  onPerPageChange?: (perPage:number)=>void;
  rowsPerPageLabel?: string;
  language?: 'en' | 'bn';
  labels?: {previous:string;next:string;showing:string;of:string;records:string;page:string;navigation?:string};
};
export function TaxPayTablePagination({page,perPage,total,onPageChange,labels,alwaysShow=false,pageSizes,onPerPageChange,rowsPerPageLabel,language}:TaxPayTablePaginationProps) {
  if(!Number.isFinite(perPage)||perPage<=0||!Number.isFinite(total)||total<0||(!alwaysShow&&total<=perPage))return null;
  const pages=Math.max(1,Math.ceil(total/perPage));
  const current=Math.max(1,Math.min(pages,Math.trunc(page)||1));
  const from=total===0?0:(current-1)*perPage+1;
  const to=Math.min(current*perPage,total);
  const inferredBn=language==='bn'||(language===undefined&&Boolean(labels?.page&&/[\u0980-\u09FF]/.test(labels.page)));
  const resolvedRowsPerPage=rowsPerPageLabel??(inferredBn?'প্রতি পৃষ্ঠায় সারি':'Rows per page');
  const text=inferredBn
    ? {previous:'আগের',next:'পরের',showing:'দেখানো হচ্ছে',of:'মোট',records:'রেকর্ড',page:'পৃষ্ঠা',navigation:'পৃষ্ঠা নেভিগেশন',...labels}
    : {previous:'Previous',next:'Next',showing:'Showing',of:'of',records:'records',page:'Page',navigation:'Page navigation',...labels};
  const navLabel=labels?.navigation??(inferredBn?'পৃষ্ঠা নেভিগেশন':`${text.page} navigation`);
  const first=Math.max(1,Math.min(current-2,pages-4));
  const last=Math.min(pages,first+4);
  return <nav className="taxpay-table-pagination" aria-label={navLabel}>
    <div className="taxpay-table-pagination__meta">
      <span className="taxpay-table-pagination__info" role="status" aria-live="polite">
        {text.showing} {from}–{to} {text.of} {total} {text.records}
      </span>
      {pageSizes?.length&&onPerPageChange?<label className="taxpay-table-pagination__size">
        <span className="sr-only">{resolvedRowsPerPage}</span>
        <select aria-label={resolvedRowsPerPage} value={perPage} onChange={event=>{const size=Number(event.target.value);if(pageSizes.includes(size))onPerPageChange(size);}} className="taxpay-table-pagination__select">
          {pageSizes.map(size=><option key={size} value={size}>{size}</option>)}
        </select>
      </label>:null}
    </div>
    <div className="taxpay-table-pagination__controls flex-wrap">
      <button type="button" disabled={current===1} onClick={()=>onPageChange(current-1)}
        aria-label={text.previous} className="taxpay-table-pagination__button">
        <ChevronLeft size={16} aria-hidden="true"/><span className="sr-only">{text.previous}</span>
      </button>
      {Array.from({length:last-first+1},(_,index)=>first+index).map(value=>
        <button key={value} type="button" onClick={()=>onPageChange(value)}
          aria-label={text.page+' '+value} aria-current={value===current?'page':undefined}
          className="taxpay-table-pagination__page">{value}</button>
      )}
      <button type="button" disabled={current===pages} onClick={()=>onPageChange(current+1)}
        aria-label={text.next} className="taxpay-table-pagination__button">
        <span className="sr-only">{text.next}</span><ChevronRight size={16} aria-hidden="true"/>
      </button>
    </div>
  </nav>;
}

export function TaxPayTableState({
  className,
  tone='neutral',
  title,
  description,
  action,
  children,
  role,
  ...rest
}:DivProps & {
  tone?:'neutral'|'error';
  title?:ReactNode;
  description?:ReactNode;
  action?:ReactNode;
}) {
  return <div {...rest} role={role??(tone==='error'?'alert':'status')} data-tone={tone}
    className={merge('taxpay-table-state',className)}>
    {title&&<h3 className="taxpay-table-state__title">{title}</h3>}
    {description&&<p className="taxpay-table-state__description">{description}</p>}
    {children}
    {action&&<div className="taxpay-table-state__action">{action}</div>}
  </div>;
}

/** A single semantic HTML table for all desktop record grids. Domain data and
 * interactive cells remain owned by the caller, including official amounts. */
export function TaxPayUnifiedTable({className,...rest}:ComponentPropsWithoutRef<'table'>){
  return <table {...rest} data-unified-table="true" className={merge('taxpay-unified-table',className)}/>;
}

/** Shared Board-Meeting-inspired record-table layout for existing selectable
 * rows. It keeps list semantics where rows contain forms/buttons and wraps to
 * the same record card rhythm below the shared mobile breakpoint. */
type RecordListProps=Omit<DivProps,'children'> & {
  variant:'payments'|'beneficiaries'|'documents'|'exceptions';
  headers:readonly string[];
  children:ReactNode;
};
export function TaxPayRecordList({variant,headers,children,className,'aria-label':ariaLabel,...rest}:RecordListProps){
  const previousHeadingClass=variant==='payments'?'taxpayer-transaction-list__columns':variant==='beneficiaries'?'beneficiary-directory__columns':'';
  return <div {...rest} role="table" aria-label={ariaLabel} data-unified-table="true" data-record-layout={variant} className={merge('taxpay-record-list',className)}>
    <div className={merge('taxpay-record-list__columns',previousHeadingClass)} role="row">
      {headers.map((label,index)=><p key={index} role="columnheader" className="taxpay-record-list__heading">{label}</p>)}
    </div>
    <ul role="rowgroup" className="taxpay-record-list__rows">{children}</ul>
  </div>;
}

/**
 * Column-driven source of truth for Tax ledger, Payments & activity, and
 * Beneficiaries. Domain screens own business rules and cell interactions;
 * this component owns headers, row identity, responsive rendering and rhythm.
 * Official receipt and certificate print tables are excluded.
 */
/** A bounded identity summary for dense transaction cells and mobile cards.
 * The owner still supplies the original record and opens its full details;
 * no allocation, tag, reference or authorization is discarded.
 */
export function TaxPayCompactCellList<Item>({items,getKey,renderItem,moreLabel,onShowAll,visibleCount=1}:{
  items:readonly Item[];
  getKey:(item:Item)=>string;
  renderItem:(item:Item)=>ReactNode;
  moreLabel:(hiddenCount:number,totalCount:number)=>string;
  onShowAll:()=>void;
  visibleCount?:number;
}) {
  const projection=compactRecordItems(items,visibleCount);
  const hidden=projection.hiddenCount;
  return <div className="taxpay-compact-cell-list">
    {projection.visible.map(item=><div className="taxpay-compact-cell-list__item" key={getKey(item)}>
      {renderItem(item)}
    </div>)}
    {hidden>0&&<button type="button" className="taxpay-compact-cell-list__more"
      aria-label={moreLabel(hidden,items.length)}
      onClick={event=>{event.stopPropagation();onShowAll();}}>
      {moreLabel(hidden,items.length)}
    </button>}
  </div>;
}

export type TaxPayDataColumn<Row> = {
  key: string;
  header: string;
  headerContent?: ReactNode;
  renderCell: (row:Row) => ReactNode;
  cellClassName?: string;
  headerClassName?: string;
};
type UnifiedDataProps<Row> = {
  rows: readonly Row[];
  columns: readonly TaxPayDataColumn<Row>[];
  getRowKey: (row:Row) => string;
  variant: 'ledger' | 'tabular' | 'payments' | 'beneficiaries' | 'documents' | 'exceptions';
  ariaLabel: string;
  className?: string;
  testId?: string;
  mobileTestId?: string;
  getRowClassName?: (row:Row) => string;
  isSelected?: (row:Row) => boolean;
  renderMobileCard?: (row:Row) => ReactNode;
  onViewRow?: (row:Row)=>void;
  toolbar?: TaxPayRecordToolbarProps;
  emptyLabel?: string;
  loading?: boolean;
  error?: string;
  onRetry?: ()=>void;
  pagination?: TaxPayTablePaginationProps;
  language?: 'en' | 'bn';
};
export function TaxPayDataGrid<Row>({
  rows,columns,getRowKey,variant,ariaLabel,className,testId,mobileTestId,
  getRowClassName,isSelected,renderMobileCard,onViewRow,toolbar,emptyLabel,loading=false,error,onRetry,pagination,language='en'
}:UnifiedDataProps<Row>){
  const bn=language==='bn';
  const loadingText=bn?'লোড হচ্ছে…':'Loading…';
  const retryText=bn?'আবার চেষ্টা করুন':'Retry';
  if(variant==='ledger'||variant==='tabular') {
    const desktopTable = <TaxPayUnifiedTable aria-label={ariaLabel} data-testid={testId}
      className={merge('taxpay-unified-table hidden min-w-full w-full text-left md:table',className)}>
      <thead><tr>{columns.map(column=><th scope="col" key={column.key} data-column-key={column.key} className={merge('px-2.5 py-1',column.headerClassName)}>{column.headerContent??column.header}</th>)}</tr></thead>
      <tbody>{rows.map(row=><tr key={getRowKey(row)} className={getRowClassName?.(row)??'hover:bg-taxpay-light'}
        data-selected={isSelected?.(row)?'true':'false'}
        data-clickable-row={onViewRow?'true':undefined} tabIndex={onViewRow?0:undefined}
        onClick={onViewRow?(event)=>{
          if((event.target as HTMLElement).closest('button,a,input,select,textarea,[role="button"]'))return;
          event.currentTarget.focus({preventScroll:true});
          onViewRow(row);
        }:undefined}
        onKeyDown={onViewRow?(event)=>{
          if(event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){
            event.preventDefault();onViewRow(row);
          }
        }:undefined}>
        {columns.map(column=><td key={column.key} data-column-key={column.key} className={merge('p-3',column.cellClassName)}>{column.renderCell(row)}</td>)}
      </tr>)}</tbody>
    </TaxPayUnifiedTable>;
    return <>
      {toolbar&&<TaxPayRecordToolbar language={language} {...toolbar}/>}
      {loading?<TaxPayTableState>{toolbar?.title??ariaLabel}: {loadingText}</TaxPayTableState>:
       error?<TaxPayTableState><p role="alert">{error}</p>{onRetry&&<button type="button" className="taxpay-record-toolbar__retry" onClick={onRetry}>{retryText}</button>}</TaxPayTableState>:
       rows.length===0&&emptyLabel?<TaxPayTableState>{emptyLabel}</TaxPayTableState>:<>
      {variant==='tabular'?<TaxPayTableViewport className="hidden md:block" role="region" aria-label={ariaLabel} tabIndex={0}>{desktopTable}</TaxPayTableViewport>:desktopTable}
    <ul className="taxpay-mobile-table-cards grid gap-3 p-3 md:hidden" data-testid={mobileTestId} aria-label={ariaLabel} role={!renderMobileCard&&onViewRow?'group':undefined}>
      {rows.map(row=><li className={merge('taxpay-mobile-table-card',!renderMobileCard?getRowClassName?.(row):undefined)} key={getRowKey(row)}
        role={!renderMobileCard&&onViewRow?'button':undefined}
        tabIndex={!renderMobileCard&&onViewRow?0:undefined}
        onClick={!renderMobileCard&&onViewRow?(event)=>{
          const interactive=(event.target as HTMLElement).closest('button,a,input,select,textarea,[role="button"]');
          if(interactive&&interactive!==event.currentTarget)return;
          event.currentTarget.focus({preventScroll:true});
          onViewRow(row);
        }:undefined}
        onKeyDown={!renderMobileCard&&onViewRow?(event)=>{
          if(event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){
            event.preventDefault();onViewRow(row);
          }
        }:undefined}>
        {renderMobileCard ? renderMobileCard(row) : <dl className="taxpay-mobile-table-card__fields">
          {columns.map(column=><div className="taxpay-mobile-table-card__field" key={column.key}>
            <dt>{column.header}</dt>
            <dd>{column.renderCell(row)}</dd>
          </div>)}
        </dl>}
      </li>)}
    </ul>
    </>}
    {!loading&&!error&&pagination&&<TaxPayTablePagination language={language} {...pagination}/>}
  </>;
  }
  return <>
    {toolbar&&<TaxPayRecordToolbar language={language} {...toolbar}/>}
    {loading?<TaxPayTableState>{toolbar?.title??ariaLabel}: {loadingText}</TaxPayTableState>:
     error?<TaxPayTableState><p role="alert">{error}</p>{onRetry&&<button type="button" className="taxpay-record-toolbar__retry" onClick={onRetry}>{retryText}</button>}</TaxPayTableState>:
     rows.length===0&&emptyLabel?<TaxPayTableState>{emptyLabel}</TaxPayTableState>:
    <TaxPayRecordList variant={variant} aria-label={ariaLabel} className={className}
      headers={columns.map(column=>column.header)} data-testid={testId}>
      {rows.map(row=><li key={getRowKey(row)} role="row" data-selected={isSelected?.(row)?'true':'false'}
        tabIndex={onViewRow?0:undefined} className={merge('taxpay-record-list__row',getRowClassName?.(row))}
        onClick={onViewRow?(event)=>{
          if((event.target as HTMLElement).closest('button,a,input,select,textarea,[role="button"]'))return;
          onViewRow(row);
        }:undefined}
        onKeyDown={onViewRow?(event)=>{
          if(event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){
            event.preventDefault();onViewRow(row);
          }
        }:undefined}>
        {columns.map(column=><div className="taxpay-record-list__cell" role="cell" key={column.key}>
          <p className="sr-only" data-record-column-label>{column.header}: </p>{column.renderCell(row)}
        </div>)}
      </li>)}
    </TaxPayRecordList>}
    {!loading&&!error&&pagination&&<TaxPayTablePagination language={language} {...pagination}/>}
  </>;
}
