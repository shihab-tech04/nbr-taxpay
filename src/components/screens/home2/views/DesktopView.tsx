import { ArrowRight, ArrowUpRight, MessageCircle } from 'lucide-react'
import { Slider2 } from '../Slider2'
import { HeaderBrand } from '../HeaderBrand'
import { LineArt, type LineArtName } from '../lineArt'
import { HistoryRecordInfo, Home2HelpMenu, Logo, SearchPanel, Tile, type ViewProps, type Home2Action } from '../shared'
import { Home2DesktopFooterBar, Home2HeaderBar } from '../../../layout/PublicShellShared'

const surface = 'rounded-[20px] ring-1 ring-black/[0.05]'
const hover = 'transition duration-200 hover:ring-black/10 hover:shadow-[0_12px_28px_-18px_rgba(15,29,52,0.35)]'

export function DesktopView({ c, onAction, onSearch, signedIn, unreadNotificationCount, sliderPaused }: ViewProps) {
  const f = c.features
  const open = (action: Home2Action) => () => onAction(action)
  return (
    <div className="flex min-h-screen flex-col bg-[#f4f6fa]">
      <Home2HeaderBar
        variant="desktop"
        brand={<HeaderBrand />}
        c={c}
        signedIn={signedIn}
        showDashboardAction
        unreadNotificationCount={unreadNotificationCount}
        onLogin={open('login')}
        onNotifications={open('notifications')}
        onProfile={open('profile')}
      />
      <section aria-label={c.section.title} className="mx-auto w-full max-w-[1240px] flex-1 px-6 pt-4 pb-8 xl:px-8">
        <section className="grid grid-cols-[minmax(0,1fr)_clamp(320px,30vw,372px)] gap-3">
          {/* Slider 2: existing CMS, Home 2 presentation */}
          <Tile>
            <Slider2 language={c.langSwitch === 'English' ? 'bn' : 'en'} onAction={onAction} paused={sliderPaused} />
          </Tile>
          <div className="home2-v2-type flex flex-col gap-3">
            <Tile delay={80} className="home2-v2-type relative overflow-hidden rounded-[20px] bg-white p-6 ring-1 ring-[#dfe5ee]">
              <LineArt name="search" accent="#cad8ef" className="absolute top-4 right-4 size-12 text-[#162d53]" />
              <div className="relative pr-14" data-testid="home2-record-heading">
                <h2 className="text-[18px] leading-tight font-bold tracking-[-0.015em]">{c.find.title}</h2>
                <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{c.find.body}</p>
              </div>
              <div className="relative mt-3"><SearchPanel c={c} onSearch={onSearch} /></div>
            </Tile>
            <Tile delay={140} className="flex flex-1 flex-col">
              <div className={'relative flex flex-1 flex-col justify-between gap-3 overflow-hidden bg-[#cce4eb] p-4 ' + surface}>
                <LineArt name="guide" accent="#acd0dc" className="absolute top-3 right-3 size-12 text-[#162d53]" />
                <div className="relative pr-14">
                  <h3 className="text-[18px] leading-tight font-bold tracking-[-0.015em]">{c.help.title}</h3>
                  <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{c.help.body}</p>
                </div>
                <div className="relative grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="home2-card-guide-action"
                    onClick={open('guide')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-[14px] font-semibold ring-1 ring-black/5 hover:bg-white/80"
                  >
                    {c.help.guide} <ArrowRight className="size-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    data-testid="home2-card-chat-action"
                    onClick={open('help')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-white/55 px-3 text-[14px] font-semibold ring-1 ring-black/5 hover:bg-white/80"
                  >
                    <MessageCircle className="size-4 shrink-0" /> {c.help.chat}
                  </button>
                </div>
              </div>
            </Tile>
          </div>
        </section>
        <section className="home2-v2-type mt-6" aria-labelledby="features-title">
          <Tile delay={200} className="mb-3 flex items-center">
            <h2 id="features-title" className="min-w-0 text-[24px] leading-tight font-bold tracking-[-0.02em]">{c.section.title}</h2>
          </Tile>
          <div className="grid grid-cols-12 gap-3">
            <Tile delay={240} className="col-span-5">
              <button
                type="button"
                data-benefit="payments"
                onClick={open('pay')}
                className={'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#a5bce1] p-5 text-left ' + surface + ' ' + hover}
              >
                <LineArt name="wallet" accent="#cad8ef" className="absolute top-4 right-4 size-20 text-[#162d53]" />
                <div className="relative flex min-w-0 flex-col gap-3.5">
                  <div data-testid="home2-all-payments-copy" className="pr-22">
                    <h3 className="flex items-center gap-2 text-[26px] leading-tight font-bold tracking-[-0.02em]">
                      {f.all.title}{' '}
                      <ArrowUpRight className="size-5 text-[#162d53]/50 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0f1d34]" />
                    </h3>
                    <p className="mt-1.5 max-w-[340px] text-[14px] leading-snug text-[#0f1d34]/85">{f.all.body}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {f.all.chips.map((x) => (
                      <span key={x} className="rounded-md bg-white/80 px-2.5 py-1.5 text-[14px] font-medium text-[#0f1d34]">
                        {x}
                      </span>
                    ))}
                  </div>
                </div>
                <ol className="relative mt-4 grid grid-cols-3 gap-2">
                  {f.all.steps.map((step, i) => (
                    <li key={step} className="flex flex-col gap-2.5 rounded-xl bg-white/85 p-3.5">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#162d53] text-[14px] font-bold text-white">
                        {i + 1}
                      </span>
                      <span className="block text-[14px] leading-snug font-semibold text-[#0f1d34]">{step}</span>
                    </li>
                  ))}
                </ol>
              </button>
            </Tile>
            <Tile delay={280} className="col-span-4">
              <button
                type="button"
                data-benefit="history"
                onClick={open('history')}
                className={'home2-press group relative flex h-full w-full flex-col overflow-hidden bg-[#e3ddd4] p-5 text-left ' + surface + ' ' + hover}
              >
                <LineArt name="receipts" accent="#cfc6b9" className="absolute top-4 right-4 size-14 text-[#162d53]" />
                <div className="relative pr-16">
                  <h3 className="text-[18px] leading-tight font-bold tracking-[-0.015em]">{f.history.title}</h3>
                  <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{f.history.body}</p>
                </div>
                <HistoryRecordInfo history={f.history} />
              </button>
            </Tile>
            <div className="col-span-3 flex flex-col gap-3">
              <MiniTile
                benefit="certificates"
                delay={320}
                art="certificate"
                title={f.certs.title}
                body={f.certs.body}
                onClick={open('certificates')}
                tone="bg-[#cecfeb]"
                accent="#b0b1dc"
                className="flex-1"
              />
              <MiniTile
                benefit="corrections"
                delay={360}
                art="edit"
                title={f.corrections.title}
                body={f.corrections.body}
                onClick={open('corrections')}
                tone="bg-[#e3d2d4]"
                accent="#cfb5b9"
                className="flex-1"
              />
            </div>
            <WideTile
              benefit="pay-again"
              delay={400}
              art="repeat"
              title={f.again.title}
              body={f.again.body}
              onClick={open('again')}
              tone="bg-[#e3ddd4]"
              accent="#cfc6b9"
            />
            <WideTile
              benefit="saved-drafts"
              delay={440}
              art="folder"
              title={f.drafts.title}
              body={f.drafts.body}
              onClick={open('drafts')}
              tone="bg-[#d5e6d4]"
              accent="#bad4b9"
            />
            <WideTile
              benefit="security"
              delay={480}
              art="shield"
              title={f.secure.title}
              body={f.secure.body}
              onClick={open('security')}
              tone="bg-[#cad8ef]"
              accent="#a5bce1"
            />
          </div>
        </section>
      </section>
      <Home2DesktopFooterBar logo={<Logo />} c={c} onAction={onAction} />
      <Home2HelpMenu
        c={c}
        onAction={onAction}
        desktop
        triggerClass="home2-press flex h-11 items-center gap-2 rounded-full bg-white pr-4.5 pl-3.5 text-[14px] font-semibold text-[#1c3d70] shadow-[0_10px_28px_-12px_rgba(15,29,52,0.35)] ring-1 ring-[#dfe5ee] hover:bg-[#f4f7fc]"
      >
        <MessageCircle className="size-[18px]" aria-hidden /> {c.nav.help}
      </Home2HelpMenu>
    </div>
  )
}

type TileProps = {
  benefit: string
  art: LineArtName
  title: string
  body: string
  onClick: () => void
  tone: string
  accent: string
  delay: number
  className?: string
}

function MiniTile({ benefit, art, title, body, onClick, tone, accent, delay, className = '' }: TileProps) {
  return (
    <Tile delay={delay} className={className}>
      <button
        type="button"
        data-benefit={benefit}
        onClick={onClick}
        className={'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden p-4 text-left ' + surface + ' ' + tone + ' ' + hover}
      >
        <div className="flex items-start justify-between">
          <LineArt name={art} accent={accent} className="-mt-0.5 -ml-0.5 size-12 text-[#162d53]" />
          <ArrowUpRight className="size-4 text-[#5d697e] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0f1d34]" />
        </div>
        <div className="mt-2">
          <h3 className="text-[16px] leading-tight font-bold tracking-[-0.015em]">{title}</h3>
          <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{body}</p>
        </div>
      </button>
    </Tile>
  )
}

function WideTile({ benefit, art, title, body, onClick, tone, accent, delay }: TileProps) {
  return (
    <Tile delay={delay} className="col-span-4">
      <button
        type="button"
        data-benefit={benefit}
        onClick={onClick}
        className={'home2-press group relative flex h-full w-full items-center gap-3 overflow-hidden px-5 py-4 text-left ' + surface + ' ' + hover + ' ' + tone}
      >
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-[16px] leading-tight font-bold tracking-[-0.015em]">
            {title}
            <ArrowUpRight className="size-4 shrink-0 text-[#5d697e] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0f1d34]" />
          </h3>
          <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{body}</p>
        </div>
        <LineArt name={art} accent={accent} className="size-14 shrink-0 text-[#162d53]" />
      </button>
    </Tile>
  )
}