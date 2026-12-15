import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, FileText, ReceiptText, Search, Wallet, X } from 'lucide-react'
import type { Copy } from './i18n'
import { SiteLogo } from '../../layout/SiteLogo'
import { Home2BrandLink } from './HeaderBrand'

export type Home2Action = 'home' | 'pay' | 'other' | 'login' | 'notifications' | 'profile' | 'guide' | 'report' | 'help' | 'history' | 'certificates' | 'corrections' | 'again' | 'drafts' | 'status' | 'receipts' | 'security' | 'nbr'

export type ViewProps = {
  c: Copy
  onAction: (action: Home2Action) => void
  onSearch: (reference: string) => void
  signedIn: boolean
  unreadNotificationCount: number
  sliderPaused: boolean
}

export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

/** Reuse the same published Sohojkor artwork as the header. */
export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizeClass =
    size === 'lg'
      ? 'block h-12 w-[144px] shrink-0 object-contain'
      : size === 'sm'
        ? 'block h-8 w-[88px] shrink-0 object-contain object-left sm:h-9 sm:w-[110px]'
        : 'block h-10 w-[120px] shrink-0 object-contain'
  return <Home2BrandLink className="block shrink-0"><SiteLogo data-testid="home2-footer-sohojkor-logo" alt="সহজকর — আমার করেই গড়ব স্বদেশ" className={sizeClass} /></Home2BrandLink>
}

/** Shared Home 2 help disclosure. Keep the current guide and chat actions. */
export function Home2HelpMenu({c, onAction, triggerClass, children, desktop = false}: Pick<ViewProps,'c'|'onAction'> & {triggerClass:string; children:ReactNode; desktop?:boolean}) {
  const [open,setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const dismiss = (e:PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const escape = (e:KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); trigger.current?.focus() }
    }
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('keydown',escape)
    return () => { document.removeEventListener('pointerdown',dismiss); document.removeEventListener('keydown',escape) }
  },[open])
  const choose = (action:'guide'|'help') => {
    setOpen(false)
    trigger.current?.focus()
    onAction(action)
  }
  return <div ref={root} className={desktop?'home2-v2-type fixed right-6 bottom-6 z-30':'relative'}>
    <button ref={trigger} type="button" data-testid="home2-help-trigger" aria-expanded={open} aria-controls={open?id:undefined} className={triggerClass} onClick={()=>setOpen(v=>!v)}>{children}</button>
    {open && <div id={id} className="absolute right-0 bottom-full mb-2 w-48 rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-[#dfe5ee]">
      <button type="button" data-testid="home2-guide-action" className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-[14px] font-semibold text-[#1c3d70] transition-colors duration-200 ease-in-out hover:bg-[#f4f7fc]" onClick={()=>choose('guide')}>{c.help.guide}</button>
      <button type="button" data-testid="home2-chat-action" className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-[14px] font-semibold text-[#1c3d70] transition-colors duration-200 ease-in-out hover:bg-[#f4f7fc]" onClick={()=>choose('help')}>{c.help.chat}</button>
    </div>}
  </div>
}

/** Grid/bento cell with a staggered entrance. */
export function Tile({ className = '', children, delay = 0 }: { className?: string; children: ReactNode; delay?: number }) {
  return (
    <div className={`home2-rise ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}

type SearchState = { status: 'idle' } | { status: 'error' }

export function SearchPanel({ c, size = 'md', onSearch }: { c: Copy; size?: 'md' | 'lg'; onSearch: (reference: string) => void }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [state, setState] = useState<SearchState>({ status: 'idle' })
  const lg = size === 'lg'


  const submit = (e: FormEvent) => {
    e.preventDefault()
    const ref = query.trim()
    if (!ref) {
      setState({ status: 'error' })
      return
    }
    onSearch(ref)
  }

  const reset = () => {
    setState({ status: 'idle' })
  }

  return (
    <form onSubmit={submit} noValidate role="search">
      <label htmlFor={id} className="sr-only">
        {c.find.title}
      </label>
      <div
        className={`flex items-center gap-2 rounded-2xl bg-white pr-1.5 pl-4 ring-1 transition duration-200 ease-in-out focus-within:ring-2 focus-within:ring-[#7497cd]/60 shadow-[0_1px_2px_rgba(21,32,51,0.04)] ${lg ? 'h-14' : 'h-[52px]'} ${state.status === 'error' ? 'ring-[#e5484d]/60' : 'ring-[#dfe5ee]'}`}
      >
        <Search className="size-[18px] shrink-0 text-[#5d697e]" aria-hidden />
        <input
          id={id}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (state.status !== 'idle') reset()
          }}
          placeholder={c.find.placeholder}
          aria-invalid={state.status === 'error'}
          aria-describedby={state.status === 'error' ? `${id}-error` : undefined}
          autoComplete="off"
          spellCheck={false}
          type="search"
          maxLength={120}
          data-testid="home2-reference"
          className="min-w-0 flex-1 bg-transparent text-[14px] text-[#0f1d34] outline-none placeholder:text-[#7c879b]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              reset()
            }}
            className="grid size-7 shrink-0 place-items-center rounded-full text-[#5f6880] transition duration-200 ease-in-out hover:bg-[#e7e9ef]/60 hover:text-[#141b2d]"
            aria-label={c.find.clear}
          >
            <X className="size-4" />
          </button>
        )}
        <button
          type="submit"
          disabled={!query.trim()}
          className={`home2-press grid shrink-0 place-items-center rounded-xl bg-[#e4edf9] text-[#1c3d70] ring-1 ring-[#cad8ef]/70 transition duration-200 ease-in-out hover:bg-[#d3e2f7] disabled:opacity-80 ${lg ? 'size-11' : 'size-10'}`}
          aria-label={c.find.search}
        >
          <ArrowRight className="size-[18px]" />
        </button>
      </div>
      <div aria-live="polite">
        {state.status === 'error' && (
          <p id={`${id}-error`} className="mt-2 pl-1 text-[14px] font-normal text-[#d0353b]">
            {c.langSwitch === 'English' ? 'রেফারেন্স লিখুন।' : 'Enter a payment reference.'}
          </p>
        )}

      </div>
    </form>
  )
}

/** Taxpayer chips and 3 numbered white step cards inside All tax payments. */
export function PaymentStepsTrack({ all, compact = false }: { all: Copy['features']['all']; compact?: boolean }) {
  return (
    <div className={compact ? 'mt-3' : 'mt-4'}>
      <div className="flex flex-wrap gap-2">
        {all.chips.map((chip) => (
          <span
            key={chip}
            className="inline-flex items-center rounded-lg bg-white/90 px-3 py-1 text-[14px] font-medium text-[#0f1d34] ring-1 ring-black/[0.04]"
          >
            {chip}
          </span>
        ))}
      </div>
      <ol className={`grid grid-cols-3 ${compact ? 'mt-3 gap-2' : 'mt-4 gap-3'}`}>
        {all.steps.map((step, i) => {
          const num = all.stepNumbers[i] ?? `${i + 1}`
          return (
            <li
              key={step}
              className={`flex min-w-0 flex-col items-start rounded-[14px] bg-white/95 text-left ring-1 ring-black/[0.04] ${compact ? 'p-3 max-[374px]:p-2' : 'p-3.5'}`}
            >
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-[#162d53] text-[14px] font-bold text-white"
              >
                {num}
              </span>
              <span className="mt-2.5 block min-w-0 break-words text-[14px] leading-snug font-semibold text-[#0f1d34]">
                {step}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Informational rows inside the Payment History card with labeled divider and white rounded container. */
export function HistoryRecordInfo({ history, compact = false }: { history: Copy['features']['history']; compact?: boolean }) {
  const icons = [Wallet, FileText, ReceiptText]
  return (
    <div data-testid="home2-history-record-info" className={`relative min-w-0 ${compact ? 'mt-3.5' : 'mt-4'}`}>
      <div className="mb-2.5 flex items-center gap-2.5">
        <span className="text-[14px] font-bold tracking-[0.03em] text-[#534c42] uppercase">
          {history.includes}
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-[#cfc6b7]" />
      </div>
      <div className="divide-y divide-[#ece6dc] overflow-hidden rounded-[16px] bg-white/95 ring-1 ring-black/[0.04]">
        {history.records.map((record, index) => {
          const Icon = icons[index] ?? FileText
          return (
            <div
              key={record.title}
              data-testid="home2-history-record-row"
              className={`flex min-w-0 items-start ${compact ? 'gap-3 px-3.5 py-3' : 'gap-3 px-3.5 py-3'}`}
            >
              <span
                className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-[#f3efe7] text-[#5e5446]"
                aria-hidden="true"
              >
                <Icon className="size-[18px] stroke-[1.8]" />
              </span>
              <span className="min-w-0 flex-1 break-words">
                <span className="block text-[14px] leading-snug font-bold text-[#0f1d34]">{record.title}</span>
                <span className="mt-0.5 block text-[14px] leading-snug text-[#4e5b73]">{record.body}</span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

