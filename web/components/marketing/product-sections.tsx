import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CarFront,
  Check,
  Clock3,
  Luggage,
  MapPin,
  Navigation,
  Route,
  ShieldCheck,
  Smartphone,
  Star,
  Users,
} from "lucide-react";

const routes = [
  { from: "Johannesburg", to: "Durban", type: "Gauteng → KwaZulu-Natal", fare: "from R250" },
  { from: "Cape Town", to: "Gqeberha", type: "Western Cape → Eastern Cape", fare: "from R320" },
  { from: "Bloemfontein", to: "Johannesburg", type: "Free State → Gauteng", fare: "from R220" },
  { from: "Mbombela", to: "Pretoria", type: "Mpumalanga → Gauteng", fare: "from R190" },
  { from: "Rustenburg", to: "Johannesburg", type: "North West → Gauteng", fare: "from R160" },
  { from: "Kimberley", to: "Bloemfontein", type: "Northern Cape → Free State", fare: "from R210" },
  { from: "Polokwane", to: "Pretoria", type: "Limpopo → Gauteng", fare: "from R180" },
];

const provinces = [
  "Gauteng",
  "KwaZulu-Natal",
  "Western Cape",
  "Eastern Cape",
  "Free State",
  "Mpumalanga",
  "North West",
  "Northern Cape",
  "Limpopo",
];

/** Small uppercase section label with a dot, olive on light and lime on ink. */
function Eyebrow({ children, onInk = false }: { children: ReactNode; onInk?: boolean }) {
  return (
    <div className={`eyebrow inline-flex items-center gap-2 ${onInk ? "text-lime" : "text-olive"}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${onInk ? "bg-lime" : "bg-mark"}`} />
      {children}
    </div>
  );
}

const headingClass = "mt-4 text-[2.15rem] font-extrabold leading-[1.04] tracking-[-.04em] text-body sm:text-5xl";

export function ProductSections() {
  return (
    <>
      <section id="how-it-works" className="bg-canvas py-24 sm:py-28">
        <div data-reveal="soft" className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-8 lg:grid-cols-[.86fr_1.14fr] lg:items-end lg:gap-12">
            <div>
              <Eyebrow>How Vaya works</Eyebrow>
              <h2 className={headingClass}>
                Find the right trip without the guesswork.
              </h2>
            </div>

            <p className="max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
              Search the route you need, compare the people already travelling it, reserve your seat and keep the practical details together until you arrive.
            </p>
          </div>

          <div className="relative mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <span aria-hidden="true" className="absolute left-[12%] right-[12%] top-[52px] hidden border-t-2 border-dashed border-mark/30! lg:block" />
            {[
              ["01", "Search your route", "Choose where you are leaving from, where you are going and the day you want to travel."],
              ["02", "Compare your options", "See drivers, departure times, pickup points, fares, seats and luggage space."],
              ["03", "Reserve a seat", "Choose the trip that works for you and keep the booking information in one place."],
              ["04", "Travel with clarity", "Follow the trip details and stay connected to the journey from pickup to arrival."],
            ].map(([step, title, copy]) => (
              <div key={step} className="interactive-card relative flex gap-4 rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(11,11,12,.04)] sm:p-6 md:block md:p-7">
                <div className="tabular grid size-11 shrink-0 place-items-center rounded-full bg-lime text-[13px] font-extrabold text-on-lime ring-4 ring-surface">
                  {step}
                </div>
                <div>
                  <h3 className="mt-2 text-lg font-extrabold tracking-[-.025em] text-body md:mt-7">{title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-muted md:mt-2.5">{copy}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="riders" className="bg-surface py-24 sm:py-28">
        <div data-reveal="soft" className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-14 lg:grid-cols-[.88fr_1.12fr] lg:items-center">
            <div className="max-w-xl">
              <Eyebrow>For passengers</Eyebrow>
              <h2 className={headingClass}>
                Know exactly what you are booking.
              </h2>
              <p className="mt-6 text-base leading-7 text-muted sm:text-lg sm:leading-8">
                Whether you are going home, travelling for work, leaving campus or visiting family, Vaya gives you the important trip details before you commit.
              </p>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  [BadgeCheck, "Verified driver", "See the driver profile and verification status."],
                  [Route, "Clear route", "Understand pickup, destination and useful stops."],
                  [Luggage, "Luggage capacity", "Know how much bag space is available."],
                  [Users, "Seat availability", "See remaining seats before you reserve."],
                ].map(([Icon, title, copy]) => {
                  const FeatureIcon = Icon as typeof BadgeCheck;
                  return (
                    <div key={String(title)} className="interactive-card flex gap-4 rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(11,11,12,.04)] sm:block">
                      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
                        <FeatureIcon size={18} />
                      </span>
                      <div>
                        <h3 className="mt-0.5 text-[15px] font-extrabold tracking-[-.02em] text-body sm:mt-4">{String(title)}</h3>
                        <p className="mt-1 text-[13px] leading-5 text-muted sm:mt-1.5">{String(copy)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <a href="#download" className="group mt-8 inline-flex items-center gap-2.5 text-[14px] font-extrabold text-olive hover:text-olive-dark">
                Get the passenger app
                <span className="grid size-7 place-items-center rounded-full bg-lime text-on-lime">
                  <ArrowRight size={14} className="arrow-shift" />
                </span>
              </a>
            </div>

            <div className="relative">
              <div data-reveal="scale" className="pointer-events-none select-none rounded-[32px] border border-line bg-canvas p-4 sm:p-6">
                <div className="mb-3 text-right text-[10px] font-bold uppercase tracking-[.12em] text-faint">Illustrative trip results</div>
                <div className="flex items-center justify-between gap-3 px-1 pb-5">
                  <div>
                    <div className="eyebrow text-olive">Trip results</div>
                    <div className="mt-1.5 text-lg font-extrabold tracking-[-.02em] text-body sm:text-xl">Johannesburg → Durban</div>
                  </div>
                  <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-lime-soft px-3 py-2 text-[11px] font-bold text-olive-dark">
                    <CalendarDays size={13} />
                    Fri, 09 Oct
                  </div>
                </div>

                <div className="space-y-3">
                  {[
                    ["LM", "Lebo Mokoena", "06:30", "R280", "Park Station", "3 seats"],
                    ["TN", "Thabo Ndlovu", "08:00", "R260", "Midrand", "2 seats"],
                    ["PM", "Precious Maseko", "14:30", "R300", "Sandton", "1 seat"],
                  ].map(([initials, name, time, price, pickup, seats], index) => (
                    <div
                      key={name}
                      className={`rounded-3xl border bg-surface p-4 ${index === 0 ? "border-mark/50! shadow-[0_14px_34px_rgba(11,11,12,.08)] ring-4 ring-lime/40" : "border-line"}`}>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="grid size-10 place-items-center rounded-full bg-lime-soft text-[12px] font-extrabold text-olive-dark">{initials}</div>
                          <div>
                            <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-body">
                              {name}
                              <BadgeCheck size={14} className="text-olive" />
                            </div>
                            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                              <Star size={11} className="fill-mark text-mark" />
                              {index === 0 ? "4.9 · 28 trips" : index === 1 ? "4.8 · 17 trips" : "4.9 · 12 trips"}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[17px] font-extrabold tracking-[-.02em] text-body">{price}</div>
                          <div className="text-[10px] text-muted">per seat</div>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-divider! pt-3 text-[11px] font-semibold text-muted">
                        <div className="flex items-center gap-1.5"><Clock3 size={13} className="text-olive" />{time}</div>
                        <div className="flex items-center gap-1.5"><MapPin size={13} className="text-olive" />{pickup}</div>
                        <div className="flex items-center gap-1.5"><Users size={13} className="text-olive" />{seats}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="absolute -bottom-7 right-5 hidden rounded-full bg-ink py-2 pl-2 pr-5 shadow-[0_18px_40px_rgba(11,11,12,.25)] sm:flex sm:items-center sm:gap-3">
                <div className="grid size-10 place-items-center rounded-full bg-ink-raised text-lime">
                  <Luggage size={17} />
                </div>
                <div>
                  <div className="text-[12px] font-bold text-on-ink">Luggage confirmed</div>
                  <div className="mt-0.5 text-[10.5px] text-on-ink-muted">Medium bag space available</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-canvas py-20 sm:py-24">
        <div data-reveal="soft" className="mx-auto grid max-w-[1280px] gap-12 px-5 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:px-10">
          <div>
            <Eyebrow>Everyday journeys</Eyebrow>
            <h2 className="mt-4 text-[2.15rem] font-extrabold leading-[1.04] tracking-[-.04em] text-body sm:text-[2.6rem]">
              Made for how South Africans actually travel.
            </h2>
            <p className="mt-5 text-base leading-7 text-muted">
              Vaya is not a tourist-transfer site. It is designed around real intercity and interprovincial travel.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Going home", "Weekend, month-end and holiday travel back to family or your home town."],
              ["Campus closing", "Students leaving university or college with luggage when residences close."],
              ["Work travel", "Regular travel between the place you live and the city where you work."],
              ["Family visits", "Trips for events, family responsibilities and planned visits in another province."],
            ].map(([title, copy]) => (
              <div key={title} className="interactive-card rounded-3xl border border-line bg-surface p-6 shadow-[0_1px_2px_rgba(11,11,12,.04)]">
                <div className="flex items-center gap-2.5 text-[15px] font-extrabold tracking-[-.02em] text-body">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-lime ring-[3px] ring-lime-soft outline outline-1 outline-mark/40" />
                  {title}
                </div>
                <div className="mt-2.5 text-sm leading-6 text-muted">{copy}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="routes" className="bg-surface py-24">
        <div data-reveal="soft" className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-[.72fr_1.28fr] lg:items-start">
            <div>
              <Eyebrow>Across South Africa</Eyebrow>
              <h2 className="mt-4 text-[2.15rem] font-extrabold leading-[1.04] tracking-[-.04em] text-body sm:text-[2.6rem]">
                One platform for routes across all nine provinces.
              </h2>
              <p className="mt-5 text-base leading-7 text-muted">
                Vaya is designed around useful route segments, so passengers can match with drivers travelling through the places they need.
              </p>
            </div>

            <div>
              <div className="mb-6 flex flex-wrap gap-2">
                {provinces.map((province) => (
                  <span key={province} className="rounded-full border border-line bg-canvas px-3.5 py-1.5 text-[12px] font-semibold text-muted">
                    {province}
                  </span>
                ))}
              </div>

              <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_1px_2px_rgba(11,11,12,.04)]">
                {routes.map((route, index) => (
                  <div
                    key={route.from + route.to}
                    className="route-row grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-divider! px-5 py-5 last:border-b-0 sm:grid-cols-[40px_1fr_auto] sm:px-6">
                    <div className="tabular hidden text-[12px] font-bold text-faint sm:block">{String(index + 1).padStart(2, "0")}</div>
                    <div className="min-w-0">
                      <div className="flex gap-3 sm:block">
                        <span aria-hidden="true" className="flex flex-col items-center py-[7px] sm:hidden">
                          <span className="size-2 rounded-full bg-lime ring-2 ring-mark/45" />
                          <span className="my-1 w-0 flex-1 border-l-2 border-dashed border-mark/50!" />
                          <span className="size-2 rounded-full bg-ink" />
                        </span>
                        <div className="flex flex-col text-[15px] font-extrabold leading-6 tracking-[-.02em] text-body sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2.5">
                          <span>{route.from}</span>
                          <span aria-hidden="true" className="hidden items-center gap-1 sm:flex">
                            <span className="size-2 rounded-full bg-lime ring-2 ring-mark/45" />
                            <span className="w-10 border-t-2 border-dashed border-mark/50!" />
                            <span className="size-2 rounded-full bg-ink" />
                          </span>
                          <span className="sr-only">to</span>
                          <span>{route.to}</span>
                        </div>
                      </div>
                      <div className="mt-1 pl-5 text-[12px] font-medium text-faint sm:pl-0">{route.type}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[15px] font-extrabold tracking-[-.02em] text-body">{route.fare}</div>
                      <div className="mt-0.5 text-[10px] font-bold uppercase tracking-[.1em] text-faint">Example route</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="drivers" data-surface="ink" className="relative overflow-hidden bg-ink py-24 text-on-ink sm:py-32">
        <div aria-hidden="true" className="absolute -right-40 top-10 size-[520px] rounded-full bg-lime/[.07] blur-3xl" />
        <div data-reveal="soft" className="relative mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-14 lg:grid-cols-[.95fr_1.05fr] lg:items-center">
            <div className="max-w-xl">
              <Eyebrow onInk>For drivers</Eyebrow>
              <h2 className="font-display mt-5 text-[clamp(2.9rem,6vw,5rem)] text-on-ink">
                Already making the trip? <span className="text-lime">Put your empty seats to work.</span>
              </h2>
              <p className="mt-6 text-base leading-7 text-on-ink-muted sm:text-lg sm:leading-8">
                Publish where you are going, when you are leaving, how many passengers you can take, the luggage capacity and your fare per seat.
              </p>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  "Set your own fare",
                  "Choose route stops",
                  "Control seat capacity",
                  "Manage passenger bookings",
                ].map((item) => (
                  <div key={item} className="flex items-center gap-2.5 text-sm font-semibold text-on-ink">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-lime text-on-lime">
                      <Check size={13} strokeWidth={3} />
                    </span>
                    {item}
                  </div>
                ))}
              </div>

              <a
                href="#download"
                className="group button-lift mt-10 inline-flex h-13 items-center gap-2.5 rounded-full bg-lime px-6 text-[15px] font-bold text-on-lime shadow-[0_14px_40px_rgba(212,255,58,.22)] hover:bg-lime-pressed hover:shadow-[0_18px_48px_rgba(212,255,58,.32)]">
                Become a Vaya driver <ArrowRight size={17} className="arrow-shift" />
              </a>
            </div>

            <div data-reveal="scale" className="pointer-events-none select-none rounded-[32px] border border-ink-line! bg-ink-card p-4 shadow-[0_40px_90px_rgba(0,0,0,.45)] sm:p-6">
              <div className="mb-3 text-right text-[10px] font-bold uppercase tracking-[.12em] text-on-ink-muted">Illustrative driver preview</div>
              <div className="rounded-3xl border border-ink-line! bg-ink p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="eyebrow text-lime">Publish a trip</div>
                    <div className="mt-1.5 text-xl font-extrabold tracking-[-.02em] text-on-ink">Where are you going?</div>
                  </div>
                  <div className="grid size-11 place-items-center rounded-2xl bg-ink-raised text-lime">
                    <CarFront size={19} />
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3">
                  {[
                    [MapPin, "Starting point", "Johannesburg"],
                    [Navigation, "Destination", "Durban"],
                    [CalendarDays, "Departure", "Fri, 09 Oct · 06:30"],
                    [Users, "Available seats", "3 passengers"],
                    [Luggage, "Luggage", "Medium capacity"],
                    [Route, "Fare per seat", "R280"],
                  ].map(([Icon, label, value]) => {
                    const FieldIcon = Icon as typeof MapPin;
                    const isFare = label === "Fare per seat";
                    return (
                      <div
                        key={String(label)}
                        className={`interactive-card flex min-h-[84px] flex-col justify-between rounded-2xl border p-3.5 ${isFare ? "border-lime/40! bg-lime/[.08]" : "border-ink-line! bg-ink-raised"}`}>
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.1em] text-on-ink-muted">
                          <FieldIcon size={13} className="shrink-0 text-lime" />
                          {String(label)}
                        </div>
                        <div className={isFare ? "font-display mt-2 text-[34px] text-lime" : "mt-2 text-[13px] font-bold text-on-ink"}>
                          {String(value)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 rounded-2xl border border-ink-line! bg-ink-raised p-4">
                  <div className="text-[10px] font-bold uppercase tracking-[.1em] text-on-ink-muted">Route stops</div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-[12px] font-semibold text-on-ink">
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-lime" />Johannesburg</span>
                    <span className="w-4 border-t-2 border-dashed border-ink-line! sm:w-6" />
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full border-2 border-lime!" />Heidelberg</span>
                    <span className="w-4 border-t-2 border-dashed border-ink-line! sm:w-6" />
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full border-2 border-lime!" />Harrismith</span>
                    <span className="w-4 border-t-2 border-dashed border-ink-line! sm:w-6" />
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-on-ink" />Durban</span>
                  </div>
                </div>

                <div className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-lime text-[13px] font-bold text-on-lime">
                  Publish trip
                  <ArrowRight size={15} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="safety" className="bg-canvas py-24 sm:py-28">
        <div data-reveal="soft" className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-14 lg:grid-cols-[.78fr_1.22fr] lg:items-start">
            <div>
              <Eyebrow>Safety by design</Eyebrow>
              <h2 className={headingClass}>
                Trust starts before a trip is published.
              </h2>
              <p className="mt-6 max-w-xl text-base leading-7 text-muted">
                Driver approval, vehicle information, booking records and reporting are built into how Vaya operates.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {[
                [BadgeCheck, "Driver verification", "Identity and licence details are reviewed before publishing access is enabled."],
                [CarFront, "Vehicle information", "Trips are linked to the approved vehicle being used for that journey."],
                [Route, "Recorded bookings", "Confirmed seats stay connected to the passenger, driver and trip."],
                [ShieldCheck, "Trip reporting", "Safety reports can be tied back to the journey and people involved."],
              ].map(([Icon, title, copy]) => {
                const FeatureIcon = Icon as typeof BadgeCheck;
                return (
                  <div key={String(title)} className="interactive-card flex gap-4 rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(11,11,12,.04)] sm:block sm:p-6">
                    <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
                      <FeatureIcon size={19} />
                    </div>
                    <div>
                      <h3 className="mt-1 text-[15px] font-extrabold tracking-[-.02em] text-body sm:mt-5">{String(title)}</h3>
                      <p className="mt-1 text-[13px] leading-6 text-muted sm:mt-2">{String(copy)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section id="download" className="bg-surface pt-24 sm:pt-28">
        <div data-reveal="soft" className="mx-auto grid max-w-[1280px] gap-14 px-5 sm:px-8 lg:grid-cols-[1.02fr_.98fr] lg:items-center lg:px-10">
          <div data-reveal="scale" className="pointer-events-none relative mx-auto min-h-[440px] w-full max-w-[600px] select-none sm:min-h-[510px]" role="img" aria-label="Illustrative Vaya mobile app previews">
            <div aria-hidden="true" className="absolute inset-x-[12%] inset-y-[14%] rounded-full bg-lime/25 blur-3xl" />
            <div className="absolute left-1/2 top-0 z-20 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold uppercase tracking-[.12em] text-faint">Illustrative app previews</div>

            <div className="interactive-card absolute left-[2%] top-[7%] w-[56%] rotate-[-5deg] rounded-[34px] bg-ink-card p-2 shadow-[0_30px_70px_rgba(11,11,12,.22)]">
              <div className="overflow-hidden rounded-[27px] bg-canvas">
                <div className="flex items-center justify-between px-4 pt-5">
                  <span className="text-[17px] font-extrabold tracking-[-.05em] text-body">
                    vaya<span className="text-mark">.</span>
                  </span>
                  <span className="grid size-7 place-items-center rounded-full bg-lime-soft text-[8px] font-extrabold text-olive-dark">TM</span>
                </div>
                <div className="p-4">
                  <div className="eyebrow text-[9px] text-olive">Find a trip</div>
                  <div className="mt-1.5 text-[14px] font-extrabold tracking-[-.02em] text-body">Cape Town → Gqeberha</div>
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center gap-2 rounded-full bg-surface px-3 py-2.5 text-[10px] font-semibold text-muted">
                      <CalendarDays size={12} className="text-olive" />
                      Fri, 16 Oct · 07:00
                    </div>
                    <div className="flex items-center gap-2 rounded-full bg-surface px-3 py-2.5 text-[10px] font-semibold text-muted">
                      <Users size={12} className="text-olive" />
                      2 passengers · Medium luggage
                    </div>
                  </div>
                  <div className="mt-4 rounded-full bg-lime py-3 text-center text-[11px] font-extrabold text-on-lime">Search rides</div>
                </div>
              </div>
            </div>

            <div className="interactive-card absolute bottom-[3%] right-[2%] w-[56%] rotate-[5deg] rounded-[34px] bg-ink-card p-2 shadow-[0_30px_70px_rgba(11,11,12,.28)]">
              <div className="overflow-hidden rounded-[27px] bg-ink">
                <div className="flex items-center justify-between px-4 pt-5">
                  <span className="text-[17px] font-extrabold tracking-[-.05em] text-on-ink">
                    vaya<span className="text-lime">.</span>
                  </span>
                  <span className="rounded-full bg-lime px-2 py-1 text-[7.5px] font-extrabold uppercase tracking-[.1em] text-on-lime">Driver</span>
                </div>
                <div className="p-4">
                  <div className="eyebrow text-[9px] text-lime">Driver trip</div>
                  <div className="mt-1.5 text-[14px] font-extrabold tracking-[-.02em] text-on-ink">Johannesburg → Durban</div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-ink-raised p-3 text-center">
                      <div className="font-display text-[24px] text-on-ink">3</div>
                      <div className="mt-1 text-[9px] font-bold text-on-ink-muted">seats</div>
                    </div>
                    <div className="rounded-2xl bg-ink-raised p-3 text-center">
                      <div className="font-display text-[24px] text-lime">R280</div>
                      <div className="mt-1 text-[9px] font-bold text-on-ink-muted">per seat</div>
                    </div>
                  </div>
                  <div className="mt-4 rounded-full bg-lime py-3 text-center text-[11px] font-extrabold text-on-lime">Manage trip</div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <Eyebrow>Vaya mobile app</Eyebrow>

            <h2 className={headingClass}>
              Your trips live in one place.
            </h2>

            <p className="mt-6 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
              Search, book, publish and manage shared trips from the same Vaya account. The public Android and iPhone download links will appear here when the first store release is ready.
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                [Smartphone, "Passenger app", "Search routes, compare drivers and manage your bookings."],
                [CarFront, "Driver mode", "Publish journeys and manage passengers from the same app."],
              ].map(([Icon, title, copy]) => {
                const AppIcon = Icon as typeof Smartphone;
                return (
                  <div key={String(title)} className="flex gap-4 rounded-3xl border border-line bg-canvas p-5 sm:block">
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
                      <AppIcon size={18} />
                    </span>
                    <div>
                      <h3 className="mt-0.5 text-[15px] font-extrabold tracking-[-.02em] text-body sm:mt-4">{String(title)}</h3>
                      <p className="mt-1 text-[13px] leading-5 text-muted sm:mt-1.5">{String(copy)}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <div className="flex min-w-[190px] items-center gap-3 rounded-full bg-ink py-2.5 pl-3 pr-6">
                <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-ink-raised text-lime">
                  <PlayGlyph />
                </span>
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-[.12em] text-on-ink-muted">Coming soon on</div>
                  <div className="mt-0.5 text-sm font-extrabold text-on-ink">Google Play</div>
                </div>
              </div>
              <div className="flex min-w-[190px] items-center gap-3 rounded-full bg-ink py-2.5 pl-3 pr-6">
                <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-ink-raised text-lime">
                  <Smartphone size={16} />
                </span>
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-[.12em] text-on-ink-muted">Coming soon on</div>
                  <div className="mt-0.5 text-sm font-extrabold text-on-ink">App Store</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-surface px-3 pb-3 pt-20 sm:px-5 sm:pb-5 sm:pt-24">
        <div className="bg-volt mx-auto flex max-w-[1280px] flex-col gap-8 overflow-hidden rounded-[36px] px-7 py-12 text-on-lime sm:rounded-[44px] sm:px-12 sm:py-16 md:flex-row md:items-end md:justify-between lg:px-16">
          <div>
            <div className="eyebrow text-on-lime/70">Ready when you are</div>
            <h2 className="font-display mt-4 text-[clamp(2.75rem,6.2vw,5.5rem)] text-on-lime">Plan the trip before travel day.</h2>
          </div>
          <a
            href="#download"
            className="group button-lift inline-flex h-14 shrink-0 items-center justify-center gap-3 self-start rounded-full bg-ink pl-6 pr-2 text-[15px] font-bold text-on-ink shadow-[0_14px_30px_rgba(11,11,12,.22)] hover:shadow-[0_18px_40px_rgba(11,11,12,.3)] md:self-auto">
            Get Vaya
            <span className="grid size-10 place-items-center rounded-full bg-lime text-on-lime">
              <ArrowRight size={17} className="arrow-shift" />
            </span>
          </a>
        </div>
      </section>

      <div className="bg-surface">
        <footer data-surface="ink" className="rounded-t-[36px] bg-ink text-on-ink sm:rounded-t-[44px]">
          <div data-reveal="soft" className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
            <div className="grid gap-10 py-14 md:grid-cols-[1.4fr_.8fr_.8fr]">
              <div>
                <Link href="/" className="inline-flex items-center gap-2.5 rounded-xl">
                  <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-lime text-[17px] font-black leading-none tracking-[-.06em] text-on-lime">
                    v.
                  </span>
                  <span className="text-[23px] font-extrabold leading-none tracking-[-.05em] text-on-ink">
                    vaya<span className="text-lime">.</span>
                  </span>
                </Link>
                <p className="mt-5 max-w-sm text-[14px] leading-6 text-on-ink-muted">
                  Shared interprovincial trips for going home, campus travel, work journeys and family visits across South Africa.
                </p>
              </div>

              <div>
                <div className="eyebrow text-lime">Explore</div>
                <div className="mt-4 grid gap-3 text-[14px] font-medium text-on-ink-muted">
                  <a href="#how-it-works" className="w-fit transition-colors hover:text-on-ink">How it works</a>
                  <a href="#riders" className="w-fit transition-colors hover:text-on-ink">For riders</a>
                  <a href="#drivers" className="w-fit transition-colors hover:text-on-ink">For drivers</a>
                </div>
              </div>

              <div>
                <div className="eyebrow text-lime">Product</div>
                <div className="mt-4 grid gap-3 text-[14px] font-medium text-on-ink-muted">
                  <a href="#routes" className="w-fit transition-colors hover:text-on-ink">Routes</a>
                  <a href="#safety" className="w-fit transition-colors hover:text-on-ink">Safety</a>
                  <a href="#download" className="w-fit transition-colors hover:text-on-ink">Mobile app</a>
                  <Link href="/admin" className="w-fit transition-colors hover:text-on-ink">Admin</Link>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-ink-line! py-6 text-[12px] text-on-ink-muted sm:flex-row sm:items-center sm:justify-between">
              <span>© 2026 Vaya. All rights reserved.</span>
              <span>Built for shared journeys across South Africa.</span>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}

/** Simple "play" triangle for the Google Play badge (lucide has no store marks). */
function PlayGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor">
      <path d="M4 2.6v10.8c0 .5.55.8.98.54l8.6-5.4a.64.64 0 0 0 0-1.08l-8.6-5.4A.64.64 0 0 0 4 2.6Z" />
    </svg>
  );
}
