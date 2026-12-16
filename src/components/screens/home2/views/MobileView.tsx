import { Suspense, useState } from 'react'
import { ArrowRight, MessageCircle } from 'lucide-react'
import { Slider2 } from '../Slider2'
import { MobileHeaderBrand } from '../HeaderBrand'
import { LineArt } from '../lineArt'
import {
  BentoHorizontalTile,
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
import { lazyWithRetry } from '../../../../utils/lazyWithRetry'

const PublicSignedInMenuDrawer = lazyWithRetry(() => import('../../../layout/PublicSignedInMenuDrawer').then(m => ({ default: m.PublicSignedInMenuDrawer })))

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
      <section aria-label={c.section.title} className="mx-auto w-full max-w-[920px] space-y-3 px-4 pt-3 sm:space-y-3.5 sm:px-6 sm:pt-4">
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

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 sm:gap-3.5">
            <Tile delay={180} className="col-span-2 sm:col-span-6">
              <button
                type="button"
                data-benefit="payments"
                onClick={open('pay')}
                className={
                  'home2-press group relative block w-full overflow-hidden bg-[#cfdcf2] p-4 text-left transition duration-200 ease-in-out sm:p-5 ' +
                  surface
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div data-testid="home2-all-payments-copy" className="min-w-0">
                    <h3 className="text-[20px] leading-tight font-bold tracking-[-0.02em] text-[#0f1d34]">
                      {f.all.title}
                    </h3>
                    <p className="mt-1 text-[14px] font-normal leading-snug text-[#3d4e6b]">{f.all.desktopBody}</p>
                  </div>
                  <LineArt name="paymentCard" accent="#b4c9ec" className="size-13 shrink-0 text-[#162d53] sm:size-[60px]" />
                </div>
                <PaymentStepsTrack all={f.all} compact />
              </button>
            </Tile>

            <Tile delay={220} className="col-span-2 sm:col-span-3">
              <button
                type="button"
                data-benefit="history"
                onClick={open('history')}
                className={
                  'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#ebe5dc] p-4 text-left transition duration-200 ease-in-out sm:p-5 ' +
                  surface
                }
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                      {f.history.title}
                    </h3>
                    <p className="mt-1 text-[14px] font-normal leading-snug text-[#564e44]">{f.history.desktopBody}</p>
                  </div>
                  <LineArt name="receipts" accent="#d9d0c2" className="size-11 shrink-0 text-[#162d53]" />
                </div>
                <HistoryRecordInfo history={f.history} compact />
              </button>
            </Tile>

            <div className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-3 sm:flex sm:flex-col sm:gap-3.5">
              <BentoHorizontalTile
                benefit="certificates"
                delay={260}
                art="certificate"
                title={f.certs.title}
                body={f.certs.body}
                mobileBody={f.certs.short}
                onClick={open('certificates')}
                tone="bg-[#e0dff2]"
                bodyTone="text-[#4b4c6b]"
                accent="#c9c8e6"
                className="h-full sm:flex-1"
                compact
                stackOnMobile
              />
              <BentoHorizontalTile
                benefit="corrections"
                delay={300}
                art="edit"
                title={f.corrections.title}
                body={f.corrections.body}
                mobileBody={f.corrections.short}
                onClick={open('corrections')}
                tone="bg-[#efe0e2]"
                bodyTone="text-[#5d484c]"
                accent="#dec4c7"
                className="h-full sm:flex-1"
                compact
                stackOnMobile
              />
            </div>

            <div className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-6 sm:grid-cols-2 sm:gap-3.5 md:grid-cols-3">
              <BentoHorizontalTile
                benefit="pay-again"
                delay={340}
                art="repeat"
                title={f.again.title}
                body={f.again.body}
                mobileBody={f.again.short}
                onClick={open('again')}
                tone="bg-[#ece6dc]"
                bodyTone="text-[#564e44]"
                accent="#d9d0c2"
                className="h-full"
                compact
                stackOnMobile
              />
              <BentoHorizontalTile
                benefit="saved-drafts"
                delay={380}
                art="folder"
                title={f.drafts.title}
                body={f.drafts.body}
                mobileBody={f.drafts.short}
                onClick={open('drafts')}
                tone="bg-[#e0ede0]"
                bodyTone="text-[#425645]"
                accent="#c6dec6"
                className="h-full"
                compact
                stackOnMobile
              />
              <BentoHorizontalTile
                benefit="security"
                delay={420}
                art="shield"
                title={f.secure.title}
                body={f.secure.body}
                onClick={open('security')}
                tone="bg-[#dfe7f5]"
                bodyTone="text-[#42536e]"
                accent="#c3d3ec"
                className="col-span-2 md:col-span-1"
                compact
              />
            </div>

            {!tablet && (
              <Tile delay={460} className="col-span-2">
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
      {signedIn && menuOpen && (
        <Suspense fallback={null}>
          <PublicSignedInMenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
        </Suspense>
      )}
    </div>
  )
}