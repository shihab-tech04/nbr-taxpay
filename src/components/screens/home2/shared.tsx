import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, CreditCard, FileCheck, FileText, History, Search, X } from 'lucide-react'
import type { Copy } from './i18n'
import { LineArt, type LineArtName } from './lineArt'
import { SiteLogo } from '../../layout/SiteLogo'
import { Home2BrandLink } from './HeaderBrand'

export type Home2Action = 'home' | 'pay' | 'other' | 'login' | 'notifications' | 'profile' | 'guide' | 'report' | 'help' | 'history' | 'certificates' | 'corrections' | 'again' | 'drafts' | 'status' | 'receipts' | 'security' | 'nbr'

export type ViewProps = {
  c: Copy
  onAction: (action: Home2Action) => void
  onSearch: (reference: string) => void
  onToggleLang: () => void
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

export function SearchPanel({
  c,
  size = 'md',
  onSearch,
  describedById,
  desktop = false,
}: {
  c: Copy
  size?: 'md' | 'lg'
  onSearch: (reference: string) => void
  describedById?: string
  desktop?: boolean
}) {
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

  const describedBy =
    [describedById, state.status === 'error' ? `${id}-error` : null].filter(Boolean).join(' ') || undefined

  return (
    <form onSubmit={submit} noValidate role="search">
      <label htmlFor={id} className="sr-only">
        {c.find.title}
      </label>
      <div
        className={`flex items-center gap-2 rounded-2xl bg-white pr-1.5 pl-4 ring-1 transition duration-200 ease-in-out focus-within:ring-2 focus-within:ring-[#7497cd]/60 shadow-[0_1px_2px_rgba(21,32,51,0.04)] ${lg ? 'h-14' : desktop ? 'h-[50px]' : 'h-[52px]'} ${state.status === 'error' ? 'ring-[#e5484d]/60' : 'ring-[#dfe5ee]'}`}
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
          aria-describedby={describedBy}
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

const bentoSurface = 'rounded-[20px] ring-1 ring-black/[0.04]'
const bentoHover =
  'transition duration-200 ease-in-out hover:ring-black/[0.1] hover:shadow-[0_14px_30px_-18px_rgba(15,29,52,0.28)]'
const bentoDesktopHover =
  'transition duration-200 ease-in-out hover:ring-black/[0.1] hover:shadow-[0_6px_16px_-10px_rgba(15,29,52,0.16)]'

export type BentoHorizontalTileProps = {
  benefit: string
  art: LineArtName
  title: string
  body: string
  mobileBody?: string
  onClick: () => void
  tone: string
  bodyTone: string
  accent: string
  delay: number
  className?: string
  compact?: boolean
  stackOnMobile?: boolean
  desktop?: boolean
}

/** Shared bento tile matching the approved desktop design while supporting a crisp 2-column bento grid on phones. */
export function BentoHorizontalTile({
  benefit,
  art,
  title,
  body,
  mobileBody,
  onClick,
  tone,
  bodyTone,
  accent,
  delay,
  className = '',
  compact = false,
  stackOnMobile = false,
  desktop = false,
}: BentoHorizontalTileProps) {
  const layoutClass = stackOnMobile
    ? 'flex h-full w-full flex-col justify-between gap-3.5 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-4.5'
    : desktop
      ? 'flex h-full w-full items-center justify-between gap-3 p-5'
      : `flex h-full w-full items-center justify-between gap-3 ${compact ? 'px-4 py-4 sm:px-5 sm:py-4.5' : 'px-5 py-4.5'}`

  const headingClass = desktop
    ? 'break-words text-[18px] leading-snug font-semibold tracking-[-0.015em] text-[#0f1d34]'
    : 'break-words text-[16px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]'

  return (
    <Tile delay={delay} className={className}>
      <button
        type="button"
        data-benefit={benefit}
        onClick={onClick}
        className={
          `home2-press group relative overflow-hidden text-left ${layoutClass} ` +
          bentoSurface +
          ' ' +
          (desktop ? bentoDesktopHover : bentoHover) +
          ' ' +
          tone
        }
      >
        <div className={`min-w-0 flex-1 ${stackOnMobile ? 'order-2 sm:order-1' : ''}`}>
          <h3 className={headingClass}>{title}</h3>
          {mobileBody ? (
            <>
              <p className={`mt-1 break-words text-[14px] font-normal leading-snug sm:hidden ${bodyTone}`}>{mobileBody}</p>
              <p className={`mt-1 hidden text-[14px] font-normal leading-snug sm:block ${bodyTone}`}>{body}</p>
            </>
          ) : (
            <p className={`mt-1 break-words text-[14px] font-normal leading-snug ${bodyTone}`}>{body}</p>
          )}
        </div>
        <LineArt
          name={art}
          accent={accent}
          className={`shrink-0 text-[#162d53] ${stackOnMobile ? 'order-1 size-10 sm:order-2 sm:size-11' : 'size-11'}`}
        />
      </button>
    </Tile>
  )
}

/** Connected 3-step horizontal dotted stepper inside All tax payments (responsive across desktop and mobile). */
export function PaymentStepsTrack({
  all,
  compact = false,
  desktop = false,
}: {
  all: Copy['features']['all']
  compact?: boolean
  desktop?: boolean
}) {
  const icons = [FileText, CreditCard, FileCheck]
  return (
    <div className={`relative pt-1 pb-0.5 ${desktop ? 'mt-4' : compact ? 'mt-4.5 sm:mt-6' : 'mt-6'}`}>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute right-[17%] left-[17%] border-t-2 border-dotted border-[#8ea5cb] ${compact ? 'top-[26px] sm:top-[30px]' : 'top-[30px]'}`}
      />
      <ol className={`relative z-10 grid grid-cols-3 ${compact ? 'gap-2.5 sm:gap-3' : 'gap-3'}`}>
        {all.desktopSteps.map((step, index) => {
          const Icon = icons[index] ?? FileText
          const tag = all.desktopStepTags[index] ?? `Step 0${index + 1}`
          return (
            <li key={step} className="flex min-w-0 flex-col items-center px-0.5 text-center">
              <span
                aria-hidden="true"
                className={`grid shrink-0 place-items-center bg-white text-[#162d53] ring-1 ring-black/[0.04] ${desktop ? 'size-[52px] rounded-[14px]' : compact ? 'size-[44px] rounded-[13px] shadow-[0_2px_8px_rgba(15,29,52,0.06)] sm:size-[52px] sm:rounded-[14px]' : 'size-[52px] rounded-[14px] shadow-[0_2px_8px_rgba(15,29,52,0.06)]'}`}
              >
                <Icon className={compact ? 'size-[20px] stroke-[1.75] sm:size-[22px]' : 'size-[22px] stroke-[1.75]'} />
              </span>
              <span
                className={`block text-[14px] leading-tight font-medium tracking-[0.03em] text-[#4a5c78] uppercase ${desktop ? 'mt-2.5' : compact ? 'mt-2.5 sm:mt-3' : 'mt-3'}`}
              >
                {tag}
              </span>
              <span
                className={`mt-0.5 block min-w-0 break-words text-[14px] leading-[1.25] text-[#0f1d34] ${desktop ? 'font-medium' : 'font-bold'}`}
              >
                {step}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Clean 2-row inline summary inside the Payment history card (responsive across desktop and mobile). */
export function HistoryRecordInfo({
  history,
  compact = false,
  desktop = false,
}: {
  history: Copy['features']['history']
  compact?: boolean
  desktop?: boolean
}) {
  const icons = [History, FileText]
  return (
    <div
      data-testid="home2-history-record-info"
      className={`divide-y divide-[#dcd4c7] ${desktop ? 'mt-3.5' : compact ? 'mt-4 sm:mt-5' : 'mt-5'}`}
    >
      {history.desktopRecords.map((record, index) => {
        const Icon = icons[index] ?? FileText
        return (
          <div
            key={record.title}
            data-testid="home2-history-record-row"
            className={`flex min-w-0 items-center gap-3 ${desktop ? (index === 0 ? 'pb-3' : 'pt-3') : index === 0 ? 'pb-3.5' : 'pt-3.5'}`}
          >
            <span
              aria-hidden="true"
              className={`grid size-10 shrink-0 place-items-center rounded-[12px] bg-white text-[#162d53] ring-1 ring-black/[0.04] ${desktop ? '' : 'shadow-[0_1px_4px_rgba(15,29,52,0.05)]'}`}
            >
              <Icon className="size-[19px] stroke-[1.8]" />
            </span>
            <span className="min-w-0 flex-1 break-words">
              <span className={`block text-[14px] leading-snug text-[#0f1d34] ${desktop ? 'font-semibold' : 'font-bold'}`}>
                {record.title}
              </span>
              <span className="mt-0.5 block text-[14px] leading-snug text-[#564e44]">{record.body}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}


