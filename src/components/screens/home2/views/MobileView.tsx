import { useState } from 'react'
import { MessageCircle } from 'lucide-react'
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

const surface = 'rounded-[22px] ring-1 ring-black/[0.04]'

export function MobileView({ c, onAction, onSearch, signedIn, unreadNotificationCount, sliderPaused }: ViewProps) {
  const f = c.features
  const bn = c.langSwitch === 'English'
  const open = (action: Home2Action) => () => onAction(action)
  const tablet = useMediaQuery('(min-width: 640px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const { compact, resetCompact } = usePublicMobileNavCompact({ disabled: menuOpen })

  return (
    <div className="min-h-screen w-full bg-[#f5f7fb] pb-24">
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
            className="home2-v2-type flex flex-col justify-between rounded-[22px] bg-white p-4 ring-1 ring-[#dfe5ee] sm:p-5"
          >
            <div className="flex items-start justify-between gap-3" data-testid="home2-record-heading">
              <h2 className="pt-0.5 text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                {c.find.title}
              </h2>
              <LineArt name="search" accent="#cad8ef" className="size-11 shrink-0 text-[#162d53]" />
            </div>
            <div className="mt-3">
              <SearchPanel c={c} onSearch={onSearch} />
            </div>
          </Tile>

          {tablet && (
            <Tile delay={120} className="home2-v2-type flex flex-col">
              <div className={'flex flex-1 flex-col justify-between gap-3.5 bg-[#dfedf0] p-5 ' + surface}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="pt-0.5 text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                    {c.help.title}
                  </h3>
                  <LineArt name="guide" accent="#bfd9e0" className="size-11 shrink-0 text-[#162d53]" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="home2-card-guide-action"
                    onClick={open('guide')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center rounded-xl bg-white px-2.5 text-[14px] font-semibold whitespace-nowrap text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                  >
                    {c.help.guide}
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
                  'home2-press group relative block w-full overflow-hidden bg-[#d3e0f4] p-5 text-left transition duration-200 ease-in-out ' +
                  surface
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div data-testid="home2-all-payments-copy" className="min-w-0">
                    <h3 className="text-[22px] leading-tight font-bold tracking-[-0.02em] text-[#0f1d34]">
                      {f.all.title}
                    </h3>
                    <p className="mt-1 text-[14px] leading-snug text-[#3d4f6b]">{f.all.body}</p>
                  </div>
                  <LineArt name="paymentCard" accent="#b5cae8" className="size-14 shrink-0 text-[#162d53]" />
                </div>
                <PaymentStepsTrack all={f.all} compact />
              </button>
            </Tile>

            <Tile delay={220} className="sm:col-span-3">
              <button
                type="button"
                data-benefit="history"
                onClick={open('history')}
                className={
                  'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#ece5d8] p-5 text-left transition duration-200 ease-in-out ' +
                  surface
                }
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                      {f.history.title}
                    </h3>
                    <p className="mt-1 text-[14px] leading-snug text-[#534c42]">{f.history.body}</p>
                  </div>
                  <LineArt name="receipts" accent="#dcd2c1" className="size-11 shrink-0 text-[#162d53]" />
                </div>
                <HistoryRecordInfo history={f.history} compact />
              </button>
            </Tile>

            <div className="flex flex-col gap-3.5 sm:col-span-3">
              <MobileHorizontalTile
                benefit="certificates"
                delay={260}
                art="certificate"
                title={f.certs.title}
                body={f.certs.body}
                onClick={open('certificates')}
                tone="bg-[#e4e1f2]"
                bodyTone="text-[#46465f]"
                accent="#ccc7e5"
                className="flex-1"
              />
              <MobileHorizontalTile
                benefit="corrections"
                delay={300}
                art="edit"
                title={f.corrections.title}
                body={f.corrections.body}
                onClick={open('corrections')}
                tone="bg-[#efe2e4]"
                bodyTone="text-[#5b474b]"
                accent="#dfc5c9"
                className="flex-1"
              />
            </div>

            <MobileHorizontalTile
              benefit="pay-again"
              delay={340}
              art="repeat"
              title={f.again.title}
              body={f.again.body}
              onClick={open('again')}
              tone="bg-[#ece5d8]"
              bodyTone="text-[#534c42]"
              accent="#dcd2c1"
              className="sm:col-span-2"
            />
            <MobileHorizontalTile
              benefit="saved-drafts"
              delay={380}
              art="folder"
              title={f.drafts.title}
              body={f.drafts.body}
              onClick={open('drafts')}
              tone="bg-[#e2eee2]"
              bodyTone="text-[#415344]"
              accent="#c8dec8"
              className="sm:col-span-2"
            />
            <MobileHorizontalTile
              benefit="security"
              delay={420}
              art="shield"
              title={f.secure.title}
              body={f.secure.body}
              onClick={open('security')}
              tone="bg-[#e3ebf6]"
              bodyTone="text-[#42526b]"
              accent="#c6d5ec"
              className="sm:col-span-2"
            />

            {!tablet && (
              <Tile delay={460}>
                <div className={'flex flex-col justify-between gap-3.5 bg-[#dfedf0] p-4 ' + surface}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="pt-0.5 text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                      {c.help.title}
                    </h3>
                    <LineArt name="guide" accent="#bfd9e0" className="size-11 shrink-0 text-[#162d53]" />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="home2-card-guide-action"
                      onClick={open('guide')}
                      className="home2-press flex min-h-11 min-w-0 items-center justify-center rounded-xl bg-white px-2.5 text-[14px] font-semibold text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                    >
                      {c.help.guide}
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

type TileProps = {
  benefit: string
  art: LineArtName
  title: string
  body: string
  onClick: () => void
  tone: string
  bodyTone: string
  accent: string
  delay: number
  className?: string
}

function MobileHorizontalTile({
  benefit,
  art,
  title,
  body,
  onClick,
  tone,
  bodyTone,
  accent,
  delay,
  className = '',
}: TileProps) {
  return (
    <Tile delay={delay} className={className}>
      <button
        type="button"
        data-benefit={benefit}
        onClick={onClick}
        className={
          'home2-press group relative flex h-full w-full items-center justify-between gap-3.5 overflow-hidden px-5 py-4 text-left transition duration-200 ease-in-out ' +
          surface +
          ' ' +
          tone
        }
      >
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">{title}</h3>
          <p className={`mt-1 text-[14px] leading-snug ${bodyTone}`}>{body}</p>
        </div>
        <LineArt name={art} accent={accent} className="size-11 shrink-0 text-[#162d53]" />
      </button>
    </Tile>
  )
}