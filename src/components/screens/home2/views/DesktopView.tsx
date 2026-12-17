import { MessageCircle } from 'lucide-react'
import { Slider2 } from '../Slider2'
import { HeaderBrand } from '../HeaderBrand'
import { LineArt } from '../lineArt'
import {
  BentoHorizontalTile,
  HistoryRecordInfo,
  Home2HelpMenu,
  Logo,
  PaymentStepsTrack,
  SearchPanel,
  Tile,
  type ViewProps,
  type Home2Action,
} from '../shared'
import { Home2DesktopFooterBar, Home2HeaderBar } from '../../../layout/PublicShellShared'

const surface = 'rounded-[20px] ring-1 ring-black/[0.04]'
const hover =
  'transition duration-200 ease-in-out hover:ring-black/[0.1] hover:shadow-[0_6px_16px_-10px_rgba(15,29,52,0.16)]'

export function DesktopView({ c, onAction, onSearch, onToggleLang, signedIn, unreadNotificationCount, sliderPaused }: ViewProps) {
  const f = c.features
  const open = (action: Home2Action) => () => onAction(action)
  return (
    <div className="flex min-h-screen flex-col bg-[#f5f7fb]">
      <Home2HeaderBar
        variant="desktop"
        brand={<HeaderBrand />}
        c={c}
        signedIn={signedIn}
        showDashboardAction
        unreadNotificationCount={unreadNotificationCount}
        onLogin={open('login')}
        onToggleLang={onToggleLang}
        onNotifications={open('notifications')}
        onProfile={open('profile')}
      />
      <section aria-label={c.section.title} className="mx-auto w-full max-w-[1240px] flex-1 px-6 pt-5 pb-10 xl:px-8">
        <section className="grid grid-cols-[minmax(0,7fr)_minmax(0,3fr)] gap-3">
          {/* Slider 2: existing CMS, Home 2 presentation */}
          <Tile>
            <Slider2 language={c.langSwitch === 'English' ? 'bn' : 'en'} onAction={onAction} paused={sliderPaused} />
          </Tile>
          <div className="home2-v2-type flex min-w-0 flex-col gap-3">
            <Tile
              delay={80}
              className="home2-v2-type flex flex-1 flex-col justify-between gap-3 rounded-[20px] bg-white p-6 ring-1 ring-[#dfe5ee]"
            >
              <div className="flex items-center justify-between gap-3" data-testid="home2-record-heading">
                <div className="min-w-0">
                  <h2 className="text-[18px] leading-snug font-semibold tracking-[-0.015em] text-[#0f1d34]">
                    {c.find.title}
                  </h2>
                  <p id="home2-desktop-search-desc" className="sr-only text-[14px] font-normal">
                    {c.find.body}
                  </p>
                </div>
                <LineArt name="search" accent="#cad8ef" className="size-10 shrink-0 text-[#162d53]" />
              </div>
              <div>
                <SearchPanel c={c} onSearch={onSearch} describedById="home2-desktop-search-desc" desktop />
              </div>
            </Tile>
            <Tile delay={140} className="flex flex-1 flex-col">
              <div className={'flex flex-1 flex-col justify-between gap-3 bg-[#DBEDF0] px-6 py-5 ' + surface}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="min-w-0 flex-1 text-[18px] leading-snug font-semibold tracking-[-0.015em] text-[#0f1d34]">
                    {c.help.title}
                  </h3>
                  <p className="sr-only text-[14px] font-normal">{c.help.body}</p>
                  <LineArt name="guide" accent="#b9d8e0" className="size-10 shrink-0 text-[#162d53]" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-testid="home2-card-guide-action"
                    onClick={open('guide')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center rounded-xl bg-white px-3 py-2 text-center text-[14px] leading-snug font-medium text-[#0f1d34] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                  >
                    <span>{c.help.guide}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="home2-card-chat-action"
                    onClick={open('help')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-center text-[14px] leading-snug font-medium text-[#0f1d34] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                  >
                    <MessageCircle className="size-4 shrink-0 text-[#162d53]" aria-hidden="true" />
                    <span>{c.help.chat}</span>
                  </button>
                </div>
              </div>
            </Tile>
          </div>
        </section>

        <section className="home2-v2-type mt-7" aria-labelledby="features-title">
          <Tile delay={200} className="mb-3.5 flex items-center">
            <h2 id="features-title" className="min-w-0 text-[28px] leading-tight font-semibold tracking-[-0.02em] text-[#0f1d34]">
              {c.section.title}
            </h2>
          </Tile>
          <div className="space-y-3">
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <Tile delay={240}>
                <button
                  type="button"
                  data-benefit="payments"
                  onClick={open('pay')}
                  className={
                    'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#C9D8EC] p-6 text-left ' +
                    surface +
                    ' ' +
                    hover
                  }
                >
                  <div className="flex items-start justify-between gap-4">
                    <div data-testid="home2-all-payments-copy" className="min-w-0">
                      <h3 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[#0f1d34]">
                        {f.all.title}
                      </h3>
                      <p className="mt-1.5 text-[14px] font-normal leading-snug text-[#3d4e6b]">{f.all.desktopBody}</p>
                    </div>
                    <LineArt name="paymentCard" accent="#b4c9ec" className="size-[56px] shrink-0 text-[#162d53]" />
                  </div>
                  <PaymentStepsTrack all={f.all} desktop />
                </button>
              </Tile>

              <Tile delay={280}>
                <button
                  type="button"
                  data-benefit="history"
                  onClick={open('history')}
                  className={
                    'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#EBE3DA] p-5 text-left ' +
                    surface +
                    ' ' +
                    hover
                  }
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <h3 className="text-[18px] leading-snug font-semibold tracking-[-0.015em] text-[#0f1d34]">
                        {f.history.title}
                      </h3>
                      <p className="mt-1 text-[14px] font-normal leading-snug text-[#564e44]">{f.history.desktopBody}</p>
                    </div>
                    <LineArt name="receipts" accent="#d9d0c2" className="size-10 shrink-0 text-[#162d53]" />
                  </div>
                  <HistoryRecordInfo history={f.history} desktop />
                </button>
              </Tile>

              <div className="flex min-w-0 flex-col gap-3">
                <BentoHorizontalTile
                  benefit="certificates"
                  delay={320}
                  art="certificate"
                  title={f.certs.title}
                  body={f.certs.body}
                  onClick={open('certificates')}
                  tone="bg-[#E0E0F2]"
                  bodyTone="text-[#4b4c6b]"
                  accent="#c9c8e6"
                  desktop
                  className="flex-1"
                />
                <BentoHorizontalTile
                  benefit="corrections"
                  delay={360}
                  art="edit"
                  title={f.corrections.title}
                  body={f.corrections.body}
                  onClick={open('corrections')}
                  tone="bg-[#EDDFE1]"
                  bodyTone="text-[#5d484c]"
                  accent="#dec4c7"
                  desktop
                  className="flex-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <BentoHorizontalTile
                benefit="pay-again"
                delay={400}
                art="repeat"
                title={f.again.title}
                body={f.again.body}
                onClick={open('again')}
                tone="bg-[#EBE3DA]"
                bodyTone="text-[#564e44]"
                accent="#d9d0c2"
                desktop
                className="h-full"
              />
              <BentoHorizontalTile
                benefit="saved-drafts"
                delay={440}
                art="folder"
                title={f.drafts.title}
                body={f.drafts.body}
                onClick={open('drafts')}
                tone="bg-[#E1EDE0]"
                bodyTone="text-[#425645]"
                accent="#c6dec6"
                desktop
                className="h-full"
              />
              <BentoHorizontalTile
                benefit="security"
                delay={480}
                art="shield"
                title={f.secure.title}
                body={f.secure.body}
                onClick={open('security')}
                tone="bg-[#DDE8F7]"
                bodyTone="text-[#42536e]"
                accent="#c3d3ec"
                desktop
                className="h-full"
              />
            </div>
          </div>
        </section>
      </section>
      <Home2DesktopFooterBar logo={<Logo />} c={c} onAction={onAction} />
      <Home2HelpMenu
        c={c}
        onAction={onAction}
        desktop
        triggerClass="home2-press flex h-11 items-center gap-2 rounded-full bg-white pr-4.5 pl-3.5 text-[14px] font-semibold text-[#1c3d70] shadow-[0_10px_28px_-12px_rgba(15,29,52,0.35)] ring-1 ring-[#dfe5ee] transition duration-200 ease-in-out hover:bg-[#f4f7fc]"
      >
        <MessageCircle className="size-[18px]" aria-hidden /> {c.nav.help}
      </Home2HelpMenu>
    </div>
  )
}