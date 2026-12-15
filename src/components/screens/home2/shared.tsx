import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, CreditCard, FileCheck2, FileText, History, Search, X } from 'lucide-react'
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

/** Clean 3-step horizontal visual stepper with recipient chips inside All tax payments. */
export function PaymentStepsTrack({ all, compact = false }: { all: Copy['features']['all']; compact?: boolean }) {
  const stepIcons = [FileText, CreditCard, FileCheck2]
  return (
    <div className={compact ? 'mt-4' : 'mt-6'}>
      <div className="flex flex-wrap items-center gap-2">
        {all.chips.map((chip) => (
          <span
            key={chip}
            className="inline-flex items-center rounded-full bg-white/85 px-3 py-1 text-[14px] font-medium text-[#162d53] ring-1 ring-black/[0.06]"
          >
            {chip}
          </span>
        ))}
      </div>
      <ol className={`relative grid grid-cols-3 ${compact ? 'mt-4 gap-2' : 'mt-6 gap-3 pb-1'}`}>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute right-[16.666%] left-[16.666%] border-t-2 border-dotted border-[#556f99]/75 ${compact ? 'top-[24px]' : 'top-[27px]'}`}
        />
        {all.steps.map((step, i) => {
          const Icon = stepIcons[i] ?? FileText
          const num = all.stepNumbers[i] ?? `0${i + 1}`
          return (
            <li key={step} className="relative z-10 flex min-w-0 flex-col items-center text-center">
              <span
                aria-hidden="true"
                className={`grid shrink-0 place-items-center rounded-[14px] bg-white text-[#162d53] shadow-[0_6px_16px_-10px_rgba(15,29,52,0.22)] ring-1 ring-black/[0.04] transition-transform duration-200 ease-in-out group-hover:-translate-y-0.5 ${compact ? 'size-12' : 'size-[54px]'}`}
              >
                <Icon className="size-5 stroke-[1.75]" />
              </span>
              <span className="mt-2.5 block text-[14px] leading-tight font-normal text-[#2b3f60]">
                {all.stepPrefix} {num}
              </span>
              <span className="mt-0.5 block text-[14px] leading-snug font-bold text-[#0f1d34] sm:text-[15px]">
                {step}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Informational rows inside the Payment History card; clean unboxed rows with white square icon tiles. */
export function HistoryRecordInfo({ history, compact = false }: { history: Copy['features']['history']; compact?: boolean }) {
  const icons = [History, FileText, FileCheck2]
  return (
    <div data-testid="home2-history-record-info" className={`relative min-w-0 ${compact ? 'mt-3.5' : 'mt-4'}`}>
      <p className="mb-2.5 text-[14px] leading-snug font-semibold text-[#4e473e]">{history.includes}</p>
      <div className="divide-y divide-[#cec5b8]">
        {history.records.map((record, index) => {
          const Icon = icons[index] ?? FileText
          return (
            <div
              key={record.title}
              data-testid="home2-history-record-row"
              className={`flex min-w-0 items-center gap-3 ${index === 0 ? 'pb-2.5' : index === history.records.length - 1 ? 'pt-2.5' : 'py-2.5'}`}
            >
              <span
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/95 text-[#162d53] shadow-[0_2px_8px_-4px_rgba(15,29,52,0.14)] ring-1 ring-black/[0.04]"
                aria-hidden="true"
              >
                <Icon className="size-[18px] stroke-[1.8]" />
              </span>
              <span className="min-w-0 flex-1 break-words">
                <span className="block text-[14px] leading-snug font-bold text-[#0f1d34]">{record.title}</span>
                <span className="mt-0.5 block text-[14px] leading-snug font-normal text-[#4e473e]">{record.body}</span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}


