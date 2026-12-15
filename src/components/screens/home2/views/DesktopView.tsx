import { MessageCircle } from 'lucide-react'
import { Slider2 } from '../Slider2'
import { HeaderBrand } from '../HeaderBrand'
import { LineArt, type LineArtName } from '../lineArt'
import {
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
  'transition duration-200 ease-in-out hover:ring-black/[0.08] hover:shadow-[0_14px_30px_-18px_rgba(15,29,52,0.28)]'

export function DesktopView({ c, onAction, onSearch, signedIn, unreadNotificationCount, sliderPaused }: ViewProps) {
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
        onNotifications={open('notifications')}
        onProfile={open('profile')}
      />
      <section aria-label={c.section.title} className="mx-auto w-full max-w-[1240px] flex-1 px-6 pt-5 pb-10 xl:px-8">
        <section className="grid grid-cols-[minmax(0,1fr)_clamp(340px,31vw,388px)] gap-4">
          {/* Slider 2: existing CMS, Home 2 presentation (untouched) */}
          <Tile>
            <Slider2 language={c.langSwitch === 'English' ? 'bn' : 'en'} onAction={onAction} paused={sliderPaused} />
          </Tile>
          <div className="home2-v2-type flex flex-col gap-4">
            <Tile
              delay={80}
              className="home2-v2-type flex flex-1 flex-col justify-center gap-4 rounded-[22px] bg-white px-5 py-5 ring-1 ring-[#dfe5ee]"
            >
              <div className="flex items-start justify-between gap-3" data-testid="home2-record-heading">
                <div className="min-w-0">
                  <h2 className="text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                    {c.find.title}
                  </h2>
                  <p className="mt-1 text-[14px] leading-snug font-normal text-[#4d5b72]">{c.find.body}</p>
                </div>
                <LineArt name="search" accent="#cad8ef" className="size-11 shrink-0 text-[#162d53]" />
              </div>
              <div>
                <SearchPanel c={c} onSearch={onSearch} />
              </div>
            </Tile>
            <Tile delay={140} className="flex flex-1 flex-col">
              <div className={'flex flex-1 flex-col justify-center gap-4 bg-[#dfedf0] px-5 py-5 ' + surface}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1">
                  <h3 className="text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                    {c.help.title}
                  </h3>
                  <LineArt name="guide" accent="#bfd9e0" className="row-span-2 size-11 shrink-0 text-[#162d53]" />
                  <p className="text-[14px] leading-snug font-normal text-[#39535b]">{c.help.body}</p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="home2-card-guide-action"
                    onClick={open('guide')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center rounded-xl bg-white px-3 text-[14px] font-semibold text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                  >
                    {c.help.guide}
                  </button>
                  <button
                    type="button"
                    data-testid="home2-card-chat-action"
                    onClick={open('help')}
                    className="home2-press flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-[14px] font-semibold text-[#0f1d34] shadow-[0_1px_2px_rgba(15,29,52,0.04)] ring-1 ring-black/[0.04] transition duration-200 ease-in-out hover:bg-[#f7fafc]"
                  >
                    <MessageCircle className="size-4 shrink-0 text-[#162d53]" aria-hidden="true" />
                    <span className="truncate">{c.help.chat}</span>
                  </button>
                </div>
              </div>
            </Tile>
          </div>
        </section>

        <section className="home2-v2-type mt-7" aria-labelledby="features-title">
          <Tile delay={200} className="mb-4 flex items-center">
            <h2 id="features-title" className="min-w-0 text-[24px] leading-tight font-bold tracking-[-0.02em] text-[#0f1d34]">
              {c.section.title}
            </h2>
          </Tile>
          <div className="space-y-4">
            <div className="grid grid-cols-[minmax(0,1.62fr)_minmax(0,1.08fr)_minmax(0,1fr)] gap-4">
              <Tile delay={240}>
                <button
                  type="button"
                  data-benefit="payments"
                  onClick={open('pay')}
                  className={
                    'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#a5bce1] p-6 text-left ' +
                    surface +
                    ' ' +
                    hover
                  }
                >
                  <div className="flex items-start justify-between gap-4">
                    <div data-testid="home2-all-payments-copy" className="min-w-0">
                      <h3 className="text-[26px] leading-tight font-bold tracking-[-0.02em] text-[#0f1d34]">
                        {f.all.title}
                      </h3>
                      <p className="mt-1.5 text-[14px] leading-snug font-normal text-[#243959]">{f.all.body}</p>
                    </div>
                    <LineArt name="paymentCard" accent="#8ca8d6" className="size-[60px] shrink-0 text-[#162d53]" />
                  </div>
                  <PaymentStepsTrack all={f.all} />
                </button>
              </Tile>

              <Tile delay={280}>
                <button
                  type="button"
                  data-benefit="history"
                  onClick={open('history')}
                  className={
                    'home2-press group relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#e3ddd4] p-5 text-left ' +
                    surface +
                    ' ' +
                    hover
                  }
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <h3 className="text-[18px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">
                        {f.history.title}
                      </h3>
                      <p className="mt-1 text-[14px] leading-snug font-normal text-[#4e473e]">{f.history.body}</p>
                    </div>
                    <LineArt name="receipts" accent="#d2c9bc" className="size-11 shrink-0 text-[#162d53]" />
                  </div>
                  <HistoryRecordInfo history={f.history} />
                </button>
              </Tile>

              <div className="flex flex-col gap-4">
                <BentoHorizontalTile
                  benefit="certificates"
                  delay={320}
                  art="certificate"
                  title={f.certs.title}
                  body={f.certs.body}
                  onClick={open('certificates')}
                  tone="bg-[#cecfeb]"
                  bodyTone="text-[#3e3e58]"
                  accent="#b9bade"
                  className="flex-1"
                />
                <BentoHorizontalTile
                  benefit="corrections"
                  delay={360}
                  art="edit"
                  title={f.corrections.title}
                  body={f.corrections.body}
                  onClick={open('corrections')}
                  tone="bg-[#e3d2d4]"
                  bodyTone="text-[#564145]"
                  accent="#d4bcc0"
                  className="flex-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <BentoHorizontalTile
                benefit="pay-again"
                delay={400}
                art="repeat"
                title={f.again.title}
                body={f.again.body}
                onClick={open('again')}
                tone="bg-[#e3ddd4]"
                bodyTone="text-[#4e473e]"
                accent="#d2c9bc"
                className="min-h-[104px]"
              />
              <BentoHorizontalTile
                benefit="saved-drafts"
                delay={440}
                art="folder"
                title={f.drafts.title}
                body={f.drafts.body}
                onClick={open('drafts')}
                tone="bg-[#d5e6d4]"
                bodyTone="text-[#394b3c]"
                accent="#bed7bd"
                className="min-h-[104px]"
              />
              <BentoHorizontalTile
                benefit="security"
                delay={480}
                art="shield"
                title={f.secure.title}
                body={f.secure.body}
                onClick={open('security')}
                tone="bg-[#d9e5f5]"
                bodyTone="text-[#3d4d66]"
                accent="#bfd2ec"
                className="min-h-[104px]"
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

function BentoHorizontalTile({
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
          'home2-press group relative flex h-full w-full items-center justify-between gap-3 overflow-hidden px-5 py-4.5 text-left ' +
          surface +
          ' ' +
          hover +
          ' ' +
          tone
        }
      >
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] leading-snug font-bold tracking-[-0.015em] text-[#0f1d34]">{title}</h3>
          <p className={`mt-1 text-[14px] leading-snug font-normal ${bodyTone}`}>{body}</p>
        </div>
        <LineArt name={art} accent={accent} className="size-11 shrink-0 text-[#162d53]" />
      </button>
    </Tile>
  )
}