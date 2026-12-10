import Image from "next/image";
import {
  ArrowRight,
  BadgeCheck,
  CarFront,
  Luggage,
  Navigation,
  ShieldCheck,
} from "lucide-react";
import { PhoneMockup } from "@/components/marketing/phone-mockup";

const quickRoutes = [
  "Johannesburg → Durban",
  "Cape Town → Gqeberha",
  "Polokwane → Pretoria",
];

export function Hero() {
  return (
    <section
      data-surface="ink"
      className="relative isolate overflow-hidden rounded-b-[40px] bg-ink text-on-ink sm:rounded-b-[56px]">
      {/* Photo: full height on desktop, the top of the page on phones where the copy runs long. */}
      <div className="absolute inset-x-0 top-0 -z-10 h-[760px] sm:h-[880px] lg:h-full">
        <Image
          src="/images/journey-hero.png"
          alt=""
          fill
          preload
          sizes="100vw"
          className="object-cover object-[72%_center] lg:object-center"
        />
        {/* readable copy: heavy on the left and at the bottom, light over the road */}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,12,.55)_0%,rgba(11,11,12,.08)_22%,rgba(11,11,12,.3)_55%,var(--color-ink)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,11,12,.78)_0%,rgba(11,11,12,.45)_40%,rgba(11,11,12,0)_72%)]" />
      </div>

      <div className="relative mx-auto grid max-w-[1280px] px-5 pt-28 sm:px-8 sm:pt-36 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center lg:gap-12 lg:px-10 lg:pb-24 lg:pt-36 xl:gap-20">
        <div className="max-w-[720px]">
          <div className="hero-enter eyebrow inline-flex items-center gap-2 rounded-full border border-white/15! bg-white/10 px-3.5 py-2 text-lime backdrop-blur-md">
            <Navigation size={13} />
            Shared trips across South Africa
          </div>

          <h1 className="hero-enter hero-enter-delay-1 font-display mt-6 text-[clamp(3.75rem,9vw,8rem)] text-on-ink [text-shadow:0_2px_30px_rgba(0,0,0,.25)]">
            <span className="block">Ride</span>{" "}
            <span className="block text-lime">
              Together<span className="sr-only">,</span>
            </span>{" "}
            <span className="block">
              Go further<span className="sr-only">.</span>
            </span>
          </h1>

          <p className="hero-enter hero-enter-delay-2 mt-7 text-[22px] font-extrabold leading-tight tracking-[-.03em] text-on-ink sm:text-[26px]">
            Your next trip is already going your way.
          </p>

          <p className="hero-enter hero-enter-delay-2 mt-3 max-w-[560px] text-[15px] leading-7 text-white/75 sm:text-[17px] sm:leading-8">
            Vaya helps passengers find verified drivers already travelling between cities, towns and provinces. See the route, pickup point, departure time, fare, seats and luggage space before you book.
          </p>

          <div className="hero-enter hero-enter-delay-3 mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#download"
              className="group button-lift inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-lime px-7 text-[15px] font-bold text-on-lime shadow-[0_14px_40px_rgba(212,255,58,.32)] hover:bg-lime-pressed hover:shadow-[0_18px_48px_rgba(212,255,58,.42)]">
              Get the Vaya app
              <ArrowRight size={18} className="arrow-shift" />
            </a>
            <a
              href="#how-it-works"
              className="button-lift inline-flex h-14 items-center justify-center gap-2 rounded-full border border-white/35! bg-white/[.04] px-7 text-[15px] font-bold text-on-ink backdrop-blur-sm hover:border-white/60! hover:bg-white/10">
              See how it works
            </a>
          </div>

          <div className="hero-enter hero-enter-delay-4 mt-8 flex flex-wrap gap-2">
            <span className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10! bg-ink-raised/70 px-3.5 text-[12.5px] font-semibold text-on-ink backdrop-blur-md">
              <BadgeCheck size={15} className="text-lime" />
              Verified drivers
            </span>
            <span className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10! bg-ink-raised/70 px-3.5 text-[12.5px] font-semibold text-on-ink backdrop-blur-md">
              <Luggage size={15} className="text-lime" />
              Luggage-aware trips
            </span>
            <span className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10! bg-ink-raised/70 px-3.5 text-[12.5px] font-semibold text-on-ink backdrop-blur-md">
              <ShieldCheck size={15} className="text-lime" />
              Trip records
            </span>
          </div>

          <div className="hero-enter hero-enter-delay-4 mt-6 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <span className="eyebrow mr-1 block text-on-ink-muted">Popular routes</span>
            <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:mt-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
            {quickRoutes.map((route) => (
              <a
                key={route}
                href="#routes"
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-white/10! bg-white/[.06] px-3.5 text-[12.5px] font-semibold text-white/85 backdrop-blur-md transition-colors duration-200 hover:border-lime/50! hover:bg-white/10 hover:text-on-ink">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-lime" />
                {route}
              </a>
            ))}
            </div>
          </div>
        </div>

        {/* App preview: beside the copy on desktop, a peek rising out of the hero on smaller screens. */}
        <div className="relative mx-auto mt-12 h-[418px] w-full max-w-[440px] sm:mt-14 sm:h-[520px] lg:mt-0 lg:h-auto lg:max-w-none">
          <div className="absolute inset-0 overflow-hidden lg:static lg:overflow-visible">
            <div
              className="app-enter pointer-events-none flex select-none justify-center lg:justify-end"
              role="img"
              aria-label="Illustrative Vaya app preview">
              <div className="relative origin-top max-sm:scale-[.9]">
                <div aria-hidden="true" className="absolute -inset-10 -z-10 hidden rounded-full bg-lime/20 blur-3xl lg:block" />
                <PhoneMockup />
              </div>
            </div>
          </div>

          <p className="mt-4 hidden text-center text-[10px] font-bold uppercase tracking-[.12em] text-on-ink-muted lg:block lg:pr-[11px] lg:text-right">
            Illustrative app preview
          </p>

          <div className="app-float absolute -left-[200px] bottom-[150px] hidden w-[230px] rounded-3xl border border-white/10! bg-ink/80 p-4 shadow-[0_24px_60px_rgba(0,0,0,.45)] backdrop-blur-xl xl:block">
            <div className="flex items-center justify-between">
              <span className="eyebrow text-lime">Driver mode</span>
              <span className="grid size-8 place-items-center rounded-full bg-ink-raised text-lime">
                <CarFront size={15} />
              </span>
            </div>
            <div className="mt-2 text-[15px] font-extrabold tracking-[-.02em] text-on-ink">Already going there?</div>
            <p className="mt-1 text-[12px] leading-5 text-on-ink-muted">Publish your route, seats, fare and luggage space.</p>
            <a href="#drivers" className="group mt-3 inline-flex items-center gap-1.5 text-[12px] font-bold text-lime">
              Publish a trip <ArrowRight size={13} className="arrow-shift" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
