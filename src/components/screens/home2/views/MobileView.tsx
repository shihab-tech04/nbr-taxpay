import { useState } from 'react'
import { ArrowRight, ArrowUpRight, ChevronRight, MessageCircle } from 'lucide-react'
import { Slider2 } from '../Slider2'
import { MobileHeaderBrand } from '../HeaderBrand'
import { LineArt, type LineArtName } from '../lineArt'
import {
  HistoryRecordInfo,
  PaymentStepsTrack,
  SearchPanel,
  Tile,
  useMediaQuery,
  type ViewProps,
  type Home2Action,
} from '../shared'
import {
  Home2HeaderBar,
  PublicMobileBottomNav,
  PublicMobileCompactNav,
  PublicMobileFooter,
  PublicMobileMenuButton,
  usePublicMobileNavCompact,
} from '../../../layout/PublicShellShared'
import { PublicSignedInMenuDrawer } from '../../../layout/PublicSignedInMenuDrawer'

const surface = 'rounded-[20px] ring-1 ring-black/[0.04]'

export function MobileView({ c, onAction, onSearch, signedIn, unreadNotificationCount, sliderPaused }: ViewProps) {
  const f = c.features
  const bn = c.langSwitch === 'English'
  const open = (action: Home2Action) => () => onAction(action)
  const tablet = useMediaQuery('(min-width: 640px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const { compact, resetCompact } = usePublicMobileNavCompact({ disabled: menuOpen })

  return (
    <div className="min-h-screen w-full bg-[#f5f7fb] pb-[calc(112px+env(safe-area-inset-bottom))]">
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
      <section aria-label={c.section.title} className="mx-auto w-full max-w-[920px] space-y-3.5 px-4 pt-3.5 sm:px-6 sm:pt-4">
        {/* Slider 2: existing CMS, Home 2 presentation (untouched) */}
        <Tile>
          <Slider2 language={bn ? 'bn' : 'en'} onAction={onAction} paused={sliderPaused} />
        </Tile>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Tile
            delay={80}
            className="home2-v2-type flex flex-col justify-between rounded-[20px] bg-white p-4 ring-1 ring-[#dfe5ee] sm:p-5"
          >
            <div className="flex items-start justify-between gap-3" data-testid="home2-record-heading">
              <div className="min-w-0">
                <h2 className="pt-0.5 text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                  {c.find.title}
                </h2>
                <p className="mt-1 text-[14px] font-normal leading-snug text-[#4e5b73]">
                  {c.find.body}
                </p>
              </div>
              <LineArt name="search" accent="#cad8ef" className="size-11 shrink-0 text-[#162d53]" />
            </div>
            <div className="mt-3">
              <SearchPanel c={c} onSearch={onSearch} />
            </div>
          </Tile>

          {tablet && (
            <Tile delay={120} className="home2-v2-type flex flex-col">
              <div className={'flex flex-1 flex-col justify-between gap-3.5 bg-[#d5e8ed] p-5 ' + surface}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
                  <h3 className="col-start-1 row-start-1 pt-0.5 text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                    {c.help.title}
                  </h3>
                  <p className="col-start-1 row-start-2 mt-1 text-[14px] font-normal leading-snug text-[#3d5663]">
                    {c.help.body}
                  </p>
                  <LineArt name="guide" accent="#b9d8e0" className="col-start-2 row-span-2 size-12 shrink-0 text-[#162d53]" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="home2-card-guide-action"
                    onClick={open('guide')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 text-[14px] font-semibold whitespace-nowrap text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                  >
                    <span className="truncate">{c.help.guide}</span>
                    <ArrowRight className="size-4 shrink-0 text-[#162d53]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid="home2-card-chat-action"
                    onClick={open('help')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 text-[14px] font-semibold whitespace-nowrap text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                  >
                    <MessageCircle className="size-4 shrink-0 text-[#162d53]" aria-hidden="true" />
                    <span className="truncate">{c.help.chat}</span>
                  </button>
                </div>
              </div>
            </Tile>
          )}
        </div>

        <div className="home2-v2-type space-y-3.5">
          <Tile delay={140} className="px-0.5 pt-2">
            <h2 id="features-title" className="text-[22px] leading-tight font-bold tracking-[-0.02em] text-[#0f1d34]">
              {c.section.title}
            </h2>
          </Tile>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-6">
            <Tile delay={180} className="sm:col-span-6">
              <button
                type="button"
                data-benefit="payments"
                onClick={open('pay')}
                className={
                  'home2-press group relative block w-full overflow-hidden bg-[#a5bce1] p-4 text-left transition duration-200 ease-in-out sm:p-5 ' +
                  surface
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div data-testid="home2-all-payments-copy" className="min-w-0">
                    <h3 className="inline-flex items-center gap-1.5 text-[20px] leading-tight font-bold tracking-[-0.02em] text-[#0f1d34]">
                      <span>{f.all.title}</span>
                      <ArrowUpRight className="size-4 shrink-0 text-[#334b72]" aria-hidden="true" />
                    </h3>
                    <p className="mt-1 text-[14px] font-normal leading-snug text-[#273957]">{f.all.body}</p>
                  </div>
                  <LineArt name="wallet" accent="#8ca8d6" className="size-14 shrink-0 text-[#162d53]" />
                </div>
                <PaymentStepsTrack all={f.all} compact />
              </button>
            </Tile>

            <Tile delay={220} className="sm:col-span-6">
              <button
                type="button"
                data-benefit="history"
                onClick={open('history')}
                className={
                  'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#e3ddd4] p-4 text-left transition duration-200 ease-in-out sm:p-5 ' +
                  surface
                }
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                      {f.history.title}
                    </h3>
                    <p className="mt-1 text-[14px] font-normal leading-snug text-[#4e473e]">{f.history.body}</p>
                  </div>
                  <LineArt name="receipts" accent="#d1c8b8" className="size-11 shrink-0 text-[#162d53]" />
                </div>
                <HistoryRecordInfo history={f.history} compact />
              </button>
            </Tile>

            <div className="grid grid-cols-2 gap-3 sm:col-span-6 sm:grid-cols-4">
              <MobileSquareTile
                benefit="certificates"
                delay={260}
                art="certificate"
                title={f.certs.title}
                body={f.certs.short}
                onClick={open('certificates')}
                tone="bg-[#cecfeb]"
                bodyTone="text-[#414362]"
                accent="#b9bae0"
              />
              <MobileSquareTile
                benefit="corrections"
                delay={300}
                art="edit"
                title={f.corrections.title}
                body={f.corrections.short}
                onClick={open('corrections')}
                tone="bg-[#e3d2d4]"
                bodyTone="text-[#564246]"
                accent="#d2b9bc"
              />
              <MobileSquareTile
                benefit="pay-again"
                delay={340}
                art="repeat"
                title={f.again.title}
                body={f.again.short}
                onClick={open('again')}
                tone="bg-[#cce4eb]"
                bodyTone="text-[#35525c]"
                accent="#b3d4df"
              />
              <MobileSquareTile
                benefit="saved-drafts"
                delay={380}
                art="folder"
                title={f.drafts.title}
                body={f.drafts.short}
                onClick={open('drafts')}
                tone="bg-[#d5e6d4]"
                bodyTone="text-[#3b4f3e]"
                accent="#bdd6bc"
              />
            </div>

            <Tile delay={420} className="sm:col-span-6">
              <button
                type="button"
                data-benefit="security"
                onClick={open('security')}
                className={
                  'home2-press group relative flex w-full items-center gap-3.5 overflow-hidden bg-[#cedbf0] px-4 py-4 text-left transition duration-200 ease-in-out sm:px-5 ' +
                  surface
                }
              >
                <LineArt name="shield" accent="#b6c8e6" className="size-10 shrink-0 text-[#162d53]" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-[16px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                    {f.secure.title}
                  </h3>
                  <p className="mt-0.5 text-[14px] font-normal leading-snug text-[#394b66]">
                    {f.secure.body}
                  </p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-[#4c5b75]" aria-hidden="true" />
              </button>
            </Tile>

            {!tablet && (
              <Tile delay={460}>
                <div className={'flex flex-col justify-between gap-3.5 bg-[#d5e8ed] p-4 ' + surface}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
                    <h3 className="col-start-1 row-start-1 pt-0.5 text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                      {c.help.title}
                    </h3>
                    <p className="col-start-1 row-start-2 mt-1 text-[14px] font-normal leading-snug text-[#3d5663]">
                      {c.help.body}
                    </p>
                    <LineArt name="guide" accent="#b9d8e0" className="col-start-2 row-span-2 size-12 shrink-0 text-[#162d53]" />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="home2-card-guide-action"
                      onClick={open('guide')}
                      className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 text-[14px] font-semibold text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                    >
                      <span className="truncate">{c.help.guide}</span>
                      <ArrowRight className="size-4 shrink-0 text-[#162d53]" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      data-testid="home2-card-chat-action"
                      onClick={open('help')}
                      className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 text-[14px] font-semibold text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                    >
                      <MessageCircle className="size-4 shrink-0 text-[#162d53]" aria-hidden="true" />
                      <span className="truncate">{c.help.chat}</span>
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

type SquareTileProps = {
  benefit: string
  art: LineArtName
  title: string
  body: string
  onClick: () => void
  tone: string
  bodyTone: string
  accent: string
  delay: number
}

function MobileSquareTile({
  benefit,
  art,
  title,
  body,
  onClick,
  tone,
  bodyTone,
  accent,
  delay,
}: SquareTileProps) {
  return (
    <Tile delay={delay} className="h-full">
      <button
        type="button"
        data-benefit={benefit}
        onClick={onClick}
        className={
          'home2-press group relative flex h-full w-full flex-col justify-between gap-4 overflow-hidden p-4 text-left transition duration-200 ease-in-out max-[359px]:p-3 ' +
          surface +
          ' ' +
          tone
        }
      >
        <div className="flex w-full items-start justify-between gap-2">
          <LineArt name={art} accent={accent} className="size-10 shrink-0 text-[#162d53]" />
          <ArrowUpRight className="size-4 shrink-0 text-[#4c5b75]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="text-[14px] leading-snug font-bold tracking-[-0.01em] text-[#0f1d34]">{title}</h3>
          <p className={`mt-1 text-[14px] font-normal leading-snug ${bodyTone}`}>{body}</p>
        </div>
      </button>
    </Tile>
  )
}