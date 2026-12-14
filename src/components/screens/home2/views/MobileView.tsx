import { useState } from 'react'
import { ArrowRight, ArrowUpRight, ChevronRight, MessageCircle } from 'lucide-react'
import { Slider2 } from '../Slider2'
import { MobileHeaderBrand } from '../HeaderBrand'
import { LineArt, type LineArtName } from '../lineArt'
import { HistoryRecordInfo, SearchPanel, Tile, useMediaQuery, type ViewProps, type Home2Action } from '../shared'
import {
  Home2HeaderBar,
  PublicMobileBottomNav,
  PublicMobileCompactNav,
  PublicMobileFooter,
  PublicMobileMenuButton,
  usePublicMobileNavCompact,
} from '../../../layout/PublicShellShared'
import { PublicSignedInMenuDrawer } from '../../../layout/PublicSignedInMenuDrawer'

const surface = 'rounded-[20px] ring-1 ring-black/[0.05]'

export function MobileView({ c, onAction, onSearch, signedIn, unreadNotificationCount, sliderPaused }: ViewProps) {
  const f = c.features
  const bn = c.langSwitch === 'English'
  const open = (action: Home2Action) => () => onAction(action)
  const tablet = useMediaQuery('(min-width: 640px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const { compact, resetCompact } = usePublicMobileNavCompact({ disabled: menuOpen })

  return (
    <div className="min-h-screen w-full bg-[#f4f6fa] pb-24">
      <Home2HeaderBar
        variant="mobile"
        brand={<MobileHeaderBrand />}
        c={c}
        signedIn={signedIn}
        leadingAction={
          signedIn ? (
            <PublicMobileMenuButton bn={bn} expanded={menuOpen} onClick={() => setMenuOpen(true)} />
          ) : undefined
        }
        symmetricCenter={signedIn}
        showDashboardAction={signedIn}
        showNotificationsAction={false}
        showProfileAction={false}
        unreadNotificationCount={unreadNotificationCount}
        onLogin={open('login')}
        onNotifications={open('notifications')}
        onProfile={open('profile')}
        inert={compact}
        className={compact ? 'public-mobile-header--hidden' : ''}
      />
      <section aria-label={c.section.title} className="mx-auto w-full max-w-[920px] space-y-3 px-4 pt-3 sm:px-6 sm:pt-4">
        {/* Slider 2: existing CMS, Home 2 presentation */}
        <Tile>
          <Slider2 language={bn ? 'bn' : 'en'} onAction={onAction} paused={sliderPaused} />
        </Tile>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Tile delay={80} className="home2-v2-type relative overflow-hidden rounded-[20px] bg-white p-4 ring-1 ring-[#dfe5ee] sm:p-5">
            <LineArt name="search" accent="#cad8ef" className="absolute top-3.5 right-3.5 size-12 text-[#162d53]" />
            <div className="relative pr-14" data-testid="home2-record-heading">
              <h2 className="text-[18px] leading-tight font-bold tracking-[-0.015em]">{c.find.title}</h2>
              <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{c.find.body}</p>
            </div>
            <div className="relative mt-3"><SearchPanel c={c} onSearch={onSearch} /></div>
          </Tile>

          {tablet && (
          <Tile delay={120} className="home2-v2-type flex flex-col">
            <div className={'relative flex flex-1 flex-col justify-between gap-3 overflow-hidden bg-[#cce4eb] p-5 ' + surface}>
              <LineArt name="guide" accent="#acd0dc" className="absolute top-3.5 right-3.5 size-12 text-[#162d53]" />
              <div className="relative pr-14">
                <h3 className="text-[18px] leading-tight font-bold tracking-[-0.015em]">{c.help.title}</h3>
                <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{c.help.body}</p>
              </div>
              <div className="relative flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="home2-card-guide-action"
                  onClick={open('guide')}
                  className="home2-press flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-2.5 text-[14px] font-semibold whitespace-nowrap ring-1 ring-black/5 hover:bg-white/80"
                >
                  {c.help.guide} <ArrowRight className="size-4 shrink-0" />
                </button>
                <button
                  type="button"
                  data-testid="home2-card-chat-action"
                  onClick={open('help')}
                  className="home2-press flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/55 px-2.5 text-[14px] font-semibold whitespace-nowrap ring-1 ring-black/5 hover:bg-white/80"
                >
                  <MessageCircle className="size-4 shrink-0" /> {c.help.chat}
                </button>
              </div>
            </div>
          </Tile>
          )}
        </div>

        <div className="home2-v2-type space-y-3">
          <Tile delay={140} className="px-1 pt-2 pb-0.5">
            <h2 id="features-title" className="text-[22px] leading-tight font-bold tracking-[-0.02em]">{c.section.title}</h2>
          </Tile>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <Tile delay={180} className="col-span-2 sm:col-span-6">
              <button
                type="button"
                data-benefit="payments"
                onClick={open('pay')}
                className={'home2-press relative block w-full overflow-hidden bg-[#a5bce1] p-4 text-left sm:p-5 ' + surface}
              >
                <LineArt name="wallet" accent="#cad8ef" className="absolute top-4 right-4 size-18 text-[#162d53]" />
                <div data-testid="home2-all-payments-copy" className="relative pr-20">
                  <h3 className="relative flex items-center gap-1.5 text-[20px] leading-tight font-bold tracking-[-0.02em]">
                    {f.all.title} <ArrowUpRight className="size-4 text-[#162d53]/50" />
                  </h3>
                  <p className="relative mt-1 max-w-[320px] text-[14px] leading-snug text-[#0f1d34]/85">{f.all.body}</p>
                </div>
                <div className="relative mt-3 flex flex-wrap gap-1.5">
                  {f.all.chips.map((x) => (
                    <span key={x} className="rounded-md bg-white/75 px-2.5 py-0.5 text-[14px] font-medium text-[#0f1d34]">
                      {x}
                    </span>
                  ))}
                </div>
                <ol className="relative mt-3 grid grid-cols-3 gap-2">
                  {f.all.steps.map((step, i) => (
                    <li key={step} className="rounded-xl bg-white/80 p-2.5 sm:p-3">
                      <span className="grid size-7 place-items-center rounded-full bg-[#162d53] text-[14px] font-bold text-white">
                        {i + 1}
                      </span>
                      <span className="mt-1.5 block text-[14px] leading-snug font-semibold text-[#0f1d34]">{step}</span>
                    </li>
                  ))}
                </ol>
              </button>
            </Tile>

            <Tile delay={220} className="col-span-2 sm:col-span-4">
              <button
                type="button"
                data-benefit="history"
                onClick={open('history')}
                className={'home2-press relative flex h-full w-full flex-col overflow-hidden bg-[#e3ddd4] p-4 text-left sm:p-5 ' + surface}
              >
                <LineArt name="receipts" accent="#cfc6b9" className="absolute top-4 right-4 size-12 text-[#162d53]" />
                <div className="relative pr-14">
                  <h3 className="text-[18px] leading-tight font-bold tracking-[-0.015em]">{f.history.title}</h3>
                  <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{f.history.body}</p>
                </div>
                <HistoryRecordInfo history={f.history} compact />
              </button>
            </Tile>

            <div className="col-span-2 grid grid-cols-2 gap-3 sm:flex sm:flex-col">
              <MiniTile
                benefit="certificates"
                delay={260}
                art="certificate"
                title={f.certs.title}
                body={f.certs.short}
                onClick={open('certificates')}
                tone="bg-[#cecfeb]"
                accent="#b0b1dc"
                className="sm:flex-1"
              />
              <MiniTile
                benefit="corrections"
                delay={300}
                art="edit"
                title={f.corrections.title}
                body={f.corrections.short}
                onClick={open('corrections')}
                tone="bg-[#e3d2d4]"
                accent="#cfb5b9"
                className="sm:flex-1"
              />
            </div>

            <MiniTile
              benefit="pay-again"
              delay={340}
              art="repeat"
              title={f.again.title}
              body={f.again.short}
              onClick={open('again')}
              tone="bg-[#cce4eb]"
              accent="#acd0dc"
              className="sm:col-span-2"
            />
            <MiniTile
              benefit="saved-drafts"
              delay={380}
              art="folder"
              title={f.drafts.title}
              body={f.drafts.short}
              onClick={open('drafts')}
              tone="bg-[#d5e6d4]"
              accent="#bad4b9"
              className="sm:col-span-2"
            />

            <Tile delay={420} className="col-span-2 sm:col-span-2">
              <button
                type="button"
                data-benefit="security"
                onClick={open('security')}
                className={'home2-press relative flex h-full w-full items-center gap-3 overflow-hidden bg-[#cad8ef] p-4 text-left ' + surface}
              >
                <LineArt name="shield" accent="#a5bce1" className="size-12 shrink-0 text-[#162d53]" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-[16px] leading-tight font-bold">{f.secure.title}</h3>
                  <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{f.secure.body}</p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-[#5d697e]" />
              </button>
            </Tile>

            {!tablet && (
            <Tile delay={460} className="col-span-2">
              <div className={'relative overflow-hidden bg-[#cce4eb] p-4 ' + surface}>
                <LineArt name="guide" accent="#acd0dc" className="absolute top-4 right-4 size-12 text-[#162d53]" />
                <div className="relative pr-14">
                  <h3 className="text-[18px] leading-tight font-bold tracking-[-0.015em]">{c.help.title}</h3>
                  <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{c.help.body}</p>
                </div>
                <div className="relative mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="home2-card-guide-action"
                    onClick={open('guide')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-white px-2 text-[14px] font-semibold ring-1 ring-black/5 hover:bg-white/80"
                  >
                    {c.help.guide} <ArrowRight className="size-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    data-testid="home2-card-chat-action"
                    onClick={open('help')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-white/55 px-2 text-[14px] font-semibold ring-1 ring-black/5 hover:bg-white/80"
                  >
                    <MessageCircle className="size-4 shrink-0" /> {c.help.chat}
                  </button>
                </div>
              </div>
            </Tile>
            )}
          </div>

          <Tile delay={500}>
            <PublicMobileFooter c={c} onAction={onAction} embedded />
          </Tile>
        </div>
      </section>

      {!compact && !menuOpen && (
        <PublicMobileBottomNav c={c} activeKey="home" onAction={onAction} />
      )}
      {compact && !menuOpen && (
        <PublicMobileCompactNav
          c={c}
          signedIn={signedIn}
          activeKey="home"
          menuOpen={menuOpen}
          onOpenMenu={signedIn ? () => setMenuOpen(true) : undefined}
          onAction={onAction}
          onResetCompact={resetCompact}
        />
      )}
      {signedIn && (
        <PublicSignedInMenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
      )}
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
        className={'home2-press relative flex h-full w-full flex-col justify-between overflow-hidden p-4 text-left ' + surface + ' ' + tone}
      >
        <div className="flex items-start justify-between">
          <LineArt name={art} accent={accent} className="-mt-0.5 -ml-0.5 size-11 text-[#162d53]" />
          <ArrowUpRight className="size-4 text-[#5d697e]" />
        </div>
        <div className="mt-2">
          <h3 className="text-[14px] leading-tight font-bold tracking-[-0.01em]">{title}</h3>
          <p className="mt-1 text-[14px] leading-snug text-[#3e4b62]">{body}</p>
        </div>
      </button>
    </Tile>
  )
}