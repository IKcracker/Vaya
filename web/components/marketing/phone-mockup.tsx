import {
  ArrowRight,
  BadgeCheck,
  BatteryFull,
  Bell,
  CalendarDays,
  Car,
  CircleUser,
  House,
  MapPin,
  MessageSquare,
  Navigation,
  Search,
  Signal,
  Ticket,
  Wifi,
} from "lucide-react";

/**
 * An HTML/CSS phone showing the Vaya passenger home in the app's light Volt theme.
 * Purely illustrative: the parent decides how it is announced to assistive tech.
 */
export function PhoneMockup({ className = "" }: { className?: string }) {
  return (
    <div
      className={`relative w-[318px] rounded-[50px] bg-ink-card p-[9px] shadow-[0_50px_100px_-20px_rgba(0,0,0,.7),0_0_0_1px_rgba(255,255,255,.12)_inset] ${className}`}>
      {/* side buttons */}
      <span className="absolute -left-[3px] top-[118px] h-8 w-[3px] rounded-l-full bg-ink-raised" />
      <span className="absolute -left-[3px] top-[166px] h-14 w-[3px] rounded-l-full bg-ink-raised" />
      <span className="absolute -right-[3px] top-[150px] h-20 w-[3px] rounded-r-full bg-ink-raised" />

      <div className="relative h-[640px] overflow-hidden rounded-[41px] bg-canvas text-body">
        {/* status bar */}
        <div className="relative flex h-11 items-center justify-between px-7 pt-1 text-[12px] font-bold">
          <span className="tabular">9:41</span>
          <span className="absolute left-1/2 top-2.5 h-[25px] w-[92px] -translate-x-1/2 rounded-full bg-ink" />
          <span className="flex items-center gap-1">
            <Signal size={13} strokeWidth={2.6} />
            <Wifi size={13} strokeWidth={2.6} />
            <BatteryFull size={17} strokeWidth={2} />
          </span>
        </div>

        <div className="px-4 pt-2">
          {/* greeting */}
          <div className="flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-full bg-lime-soft text-[13px] font-extrabold text-olive-dark ring-2 ring-mark ring-offset-2 ring-offset-canvas">
              TM
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[18px] font-extrabold leading-tight tracking-[-.03em]">Hi, Thabo 👋</div>
              <div className="mt-0.5 text-[11.5px] font-medium text-muted">Rides near Johannesburg</div>
            </div>
            <div className="grid size-10 place-items-center rounded-full bg-surface shadow-[0_4px_14px_rgba(11,11,12,.07)]">
              <Bell size={16} />
            </div>
          </div>

          {/* search */}
          <div className="mt-4 flex h-[50px] items-center gap-2.5 rounded-full bg-surface pl-4 pr-[5px] shadow-[0_10px_28px_rgba(11,11,12,.07)]">
            <Search size={17} className="text-muted" />
            <span className="flex-1 text-[14.5px] font-semibold">Where to?</span>
            <span className="grid size-10 place-items-center rounded-full bg-lime text-on-lime shadow-[0_6px_16px_rgba(180,230,20,.45)]">
              <CalendarDays size={16} />
            </span>
          </div>

          {/* city chips */}
          <div className="-mr-4 mt-3 flex gap-2 overflow-hidden whitespace-nowrap">
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-mark/30! bg-lime-soft px-3 text-[11.5px] font-bold text-olive-dark">
              <Navigation size={12} />
              Johannesburg
            </span>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[11.5px] font-semibold">
              <MapPin size={12} className="text-olive" />
              Durban
            </span>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[11.5px] font-semibold">
              <MapPin size={12} className="text-olive" />
              Bloemfontein
            </span>
          </div>

          {/* next trip */}
          <div className="bg-volt relative mt-4 overflow-hidden rounded-[26px] p-4 text-on-lime shadow-[0_18px_40px_-8px_rgba(170,220,10,.55)]">
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-on-lime/[.08] px-2.5 py-1 text-[8.5px] font-extrabold uppercase tracking-[.14em]">
                <span className="size-1.5 rounded-full bg-on-lime" />
                Next trip · Tomorrow
              </span>
              <CountdownRing />
            </div>
            <div className="-mt-7 max-w-[170px] text-[19px] font-extrabold leading-[1.12] tracking-[-.03em]">
              Johannesburg → Durban
            </div>
            <div className="mt-1 text-[11px] font-semibold text-on-lime/70">2 seats · Confirmed</div>

            <div className="mt-3.5 flex items-center gap-2">
              <span className="tabular text-[17px] font-extrabold tracking-[-.02em]">08:27</span>
              <span className="h-0 flex-1 border-t-[1.5px] border-dashed border-on-lime/35!" />
              <span className="grid size-7 place-items-center rounded-full bg-ink text-lime">
                <Car size={13} />
              </span>
              <span className="h-0 flex-1 border-t-[1.5px] border-dashed border-on-lime/35!" />
              <span className="tabular text-[17px] font-extrabold tracking-[-.02em]">14:19</span>
            </div>

            <div className="mt-3.5 flex items-center justify-between">
              <span className="inline-flex h-10 items-center gap-2.5 rounded-full bg-ink pl-4 pr-[5px] text-[12.5px] font-bold text-on-ink">
                View ticket
                <span className="grid size-[30px] place-items-center rounded-full bg-lime text-on-lime">
                  <ArrowRight size={14} />
                </span>
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-bold">
                <span className="grid size-6 place-items-center rounded-full bg-surface/70 text-[8.5px] font-extrabold">TM</span>
                Thabo M.
              </span>
            </div>
          </div>

          {/* leaving soon */}
          <div className="mt-5 flex items-baseline justify-between">
            <span className="text-[15px] font-extrabold tracking-[-.02em]">Leaving soon</span>
            <span className="text-[11.5px] font-bold text-olive">Search</span>
          </div>

          <div className="mt-2.5 rounded-[22px] border border-line bg-surface p-3.5 shadow-[0_1px_2px_rgba(11,11,12,.04)]">
            <div className="flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-full bg-lime-soft text-[11px] font-extrabold text-olive-dark">LM</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[12.5px] font-extrabold">
                  Lebo M.
                  <BadgeCheck size={13} className="text-olive" />
                </div>
                <div className="text-[10.5px] text-muted">Toyota Corolla</div>
              </div>
              <div className="text-right">
                <div className="text-[16px] font-extrabold leading-none tracking-[-.02em]">R450</div>
                <div className="mt-0.5 text-[9.5px] text-muted">per seat</div>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="tabular text-[15px] font-extrabold">08:27</span>
              <span className="size-2 rounded-full bg-lime ring-2 ring-mark/40" />
              <span className="h-0 flex-1 border-t-[1.5px] border-dashed border-mark/50!" />
              <span className="text-[9.5px] font-semibold text-muted">5h 52m</span>
              <span className="h-0 flex-1 border-t-[1.5px] border-dashed border-mark/50!" />
              <span className="size-2 rounded-full bg-ink" />
              <span className="tabular text-[15px] font-extrabold">14:19</span>
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted">
              <span>Johannesburg</span>
              <span>Durban</span>
            </div>
          </div>
        </div>

        {/* floating tab bar */}
        <div className="absolute inset-x-3 bottom-3 flex h-[60px] items-center justify-between rounded-full bg-ink px-[6px] pr-4 shadow-[0_14px_30px_rgba(11,11,12,.3)]">
          <span className="inline-flex h-12 items-center gap-1.5 rounded-full bg-lime px-4 text-[12px] font-extrabold text-on-lime">
            <House size={16} />
            Home
          </span>
          <Ticket size={19} className="text-on-ink-muted" />
          <MessageSquare size={19} className="text-on-ink-muted" />
          <CircleUser size={19} className="text-on-ink-muted" />
        </div>
      </div>
    </div>
  );
}

/** The "29 HRS" dashed countdown ring from the app's next-trip card. */
function CountdownRing() {
  const ticks = Array.from({ length: 30 }, (_, index) => index);
  return (
    <div className="relative grid size-[62px] shrink-0 place-items-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full">
        {ticks.map((tick) => {
          const angle = (tick / ticks.length) * Math.PI * 2 - Math.PI / 2;
          const inner = 25;
          const outer = 30;
          return (
            <line
              key={tick}
              x1={round(32 + Math.cos(angle) * inner)}
              y1={round(32 + Math.sin(angle) * inner)}
              x2={round(32 + Math.cos(angle) * outer)}
              y2={round(32 + Math.sin(angle) * outer)}
              stroke="currentColor"
              strokeOpacity={tick < 21 ? 1 : 0.22}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="text-center leading-none">
        <div className="text-[17px] font-extrabold tracking-[-.03em]">29</div>
        <div className="mt-0.5 text-[7px] font-extrabold tracking-[.08em]">HRS</div>
      </div>
    </div>
  );
}

const round = (value: number) => Math.round(value * 100) / 100;
