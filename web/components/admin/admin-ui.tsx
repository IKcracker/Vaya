// Volt building blocks shared by the admin record pages, the admin auth screens and the
// public payment / password pages. Presentational only: no state, no data fetching.
import type { ComponentProps, ComponentType, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Database, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type IconType = ComponentType<{ className?: string }>;

/** Outline pill for buttons that sit on an ink surface. Pass to `Button variant="outline"`. */
export const inkOutlineButton =
  "border-ink-line bg-ink-raised text-on-ink hover:border-[#3A3C37] hover:bg-[#2A2B2F] focus-visible:ring-lime/50";

/** Native <select> styled like the Volt `Input`. */
export const selectClass =
  "h-10 w-full rounded-xl border border-transparent bg-field px-3 text-sm text-body outline-none transition hover:border-line focus:border-mark focus:bg-surface focus:ring-3 focus:ring-lime/45";

/** Record links inside tables. */
export const tableLink =
  "font-bold text-body underline-offset-4 transition-colors hover:text-olive hover:underline";

/** Vaya logo: a lime rounded square holding an ink "v." next to the "vaya." wordmark. */
export function VayaLogo({
  tone = "ink",
  size = "md",
  className,
}: {
  tone?: "ink" | "light";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const tile = {
    sm: "size-8 rounded-[10px] text-[16px]",
    md: "size-10 rounded-xl text-[20px]",
    lg: "size-12 rounded-[14px] text-[24px]",
  }[size];
  const word = { sm: "text-[20px]", md: "text-[24px]", lg: "text-[29px]" }[size];

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        aria-hidden="true"
        className={cn("grid shrink-0 place-items-center bg-lime font-black leading-none tracking-[-.06em] text-on-lime", tile)}>
        v.
      </span>
      <span
        className={cn(
          "font-extrabold leading-none tracking-[-.055em]",
          tone === "ink" ? "text-on-ink" : "text-body",
          word
        )}>
        vaya<span className={tone === "ink" ? "text-lime" : "text-mark"}>.</span>
      </span>
    </span>
  );
}

/** Slim ink strip at the top of every admin record page. */
export function AdminDetailBar({
  section,
  record,
  width = "wide",
}: {
  section: string;
  record: string;
  width?: "wide" | "narrow";
}) {
  return (
    <header data-surface="ink" className="sticky top-0 z-30 border-b border-ink-line bg-ink text-on-ink">
      <div
        className={cn(
          "mx-auto flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8",
          width === "wide" ? "max-w-[1440px]" : "max-w-[1200px]"
        )}>
        <Link href="/admin" aria-label="Vaya Admin CRM" className="shrink-0 rounded-xl">
          <VayaLogo size="sm" />
        </Link>
        <Badge variant="lime" className="tracking-[.12em]">
          ADMIN
        </Badge>
        <div className="ml-2 hidden min-w-0 items-center gap-2 border-l border-ink-line pl-4 text-[13px] md:flex">
          <span className="shrink-0 text-on-ink-muted">Vaya CRM / {section}</span>
          <span aria-hidden="true" className="text-on-ink-muted/50">
            /
          </span>
          <span className="truncate font-bold text-on-ink">{record}</span>
        </div>
        <Link
          href="/admin"
          className="ml-auto inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold text-on-ink-muted transition-colors duration-200 hover:bg-ink-raised hover:text-on-ink">
          <ArrowLeft className="size-4" />
          Back to CRM
        </Link>
      </div>
    </header>
  );
}

/** Page frame for a record: canvas background, ink strip, centred content column. */
export function DetailShell({
  section,
  record,
  width = "wide",
  children,
}: {
  section: string;
  record: string;
  width?: "wide" | "narrow";
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <AdminDetailBar section={section} record={record} width={width} />
      <main
        className={cn(
          "mx-auto px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8",
          width === "wide" ? "max-w-[1440px]" : "max-w-[1200px]"
        )}>
        {children}
      </main>
    </div>
  );
}

/** Eyebrow, big Jakarta title, badges + meta row, and pill actions on the right. */
export function RecordHeader({
  eyebrow,
  eyebrowIcon: EyebrowIcon,
  title,
  leading,
  badges,
  meta,
  actions,
}: {
  eyebrow: ReactNode;
  eyebrowIcon?: IconType;
  title: ReactNode;
  leading?: ReactNode;
  badges?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex min-w-0 items-center gap-4 sm:gap-5">
        {leading}
        <div className="min-w-0">
          <p className="eyebrow flex items-center gap-1.5 text-olive">
            {EyebrowIcon ? <EyebrowIcon className="size-3.5" /> : null}
            {eyebrow}
          </p>
          <h1 className="mt-2 max-w-3xl text-[28px] font-extrabold leading-[1.08] tracking-[-.035em] text-body sm:text-[36px]">
            {title}
          </h1>
          {badges || meta ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
              {badges ? <span className="flex flex-wrap items-center gap-1.5">{badges}</span> : null}
              {meta}
            </div>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap gap-2 lg:shrink-0 lg:justify-end">{actions}</div> : null}
    </div>
  );
}

/** One item in a record header's meta row. */
export function MetaItem({ icon: Icon, children }: { icon: IconType; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Icon className="size-4 shrink-0 text-olive" />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}

/** White rounded-3xl card with a title row and a hairline under it. */
export function SectionCard({
  title,
  description,
  aside,
  className,
  titleClassName,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  className?: string;
  titleClassName?: string;
  children?: ReactNode;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 border-b border-divider px-5 py-5 sm:px-6">
        <div className="min-w-0">
          <CardTitle className={cn("text-[17px] leading-6", titleClassName)}>{title}</CardTitle>
          {description ? (
            <CardDescription className="mt-1 text-[13px] leading-5">{description}</CardDescription>
          ) : null}
        </div>
        {aside}
      </CardHeader>
      {children}
    </Card>
  );
}

export type DetailItem = {
  label: string;
  value: ReactNode;
  icon?: IconType;
  wide?: boolean;
};

/** Definition list: muted label over a semibold value, hairlines between rows and columns. */
export function DetailList({
  items,
  columns = 2,
  className,
}: {
  items: DetailItem[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "-mb-px -mr-px grid",
        columns === 2 && "sm:grid-cols-2",
        columns === 3 && "sm:grid-cols-2 lg:grid-cols-3",
        className
      )}>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className={cn(
              "grid min-w-0 items-center gap-x-3.5 border-b border-r border-divider px-5 py-4 sm:px-6",
              Icon ? "grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-1",
              item.wide && "sm:col-span-full"
            )}>
            <dt className="contents">
              {Icon ? (
                <span
                  aria-hidden="true"
                  className="row-span-2 grid size-10 place-items-center self-center rounded-2xl bg-lime-soft text-olive">
                  <Icon className="size-[18px]" />
                </span>
              ) : null}
              <span className="self-end text-xs font-semibold text-muted">{item.label}</span>
            </dt>
            <dd className={cn("mt-1 self-start break-words text-[15px] font-bold leading-snug text-body", Icon && "col-start-2")}>
              {item.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export type TimelineItem = { id: string; title: string; detail: string; time: string };

/** Audit history: mark dots joined by a hairline. */
export function ActivityTimeline({ items, empty }: { items: TimelineItem[]; empty: string }) {
  if (!items.length) {
    return <p className="px-5 py-6 text-[13px] text-muted sm:px-6">{empty}</p>;
  }

  return (
    <ol className="px-5 py-5 sm:px-6">
      {items.map((item, index) => (
        <li key={item.id} className="relative flex gap-3.5 pb-5 last:pb-0">
          {index < items.length - 1 ? (
            <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-4 w-px bg-line" />
          ) : null}
          <span
            aria-hidden="true"
            className={cn(
              "relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-mark",
              index === 0 ? "bg-lime" : "bg-surface"
            )}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="text-[13px] font-bold leading-5 text-body">{item.title}</p>
              <p className="shrink-0 text-[11px] font-semibold text-faint">{item.time}</p>
            </div>
            <p className="mt-0.5 break-words text-xs leading-5 text-muted">{item.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

const noticeTones = {
  info: "bg-lime-soft text-olive-dark",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
} as const;

/** Soft rounded note for messages, warnings and errors. */
export function Notice({
  tone = "info",
  icon: Icon,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { tone?: keyof typeof noticeTones; icon?: IconType }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-2xl px-4 py-3 text-[13px] font-semibold leading-5",
        noticeTones[tone],
        className
      )}
      {...props}>
      {Icon ? <Icon className="mt-0.5 size-4 shrink-0" /> : null}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Tile that links to a related record. */
export function RelatedLink({
  href,
  label,
  title,
  detail,
  icon: Icon,
  stacked = false,
}: {
  href: string;
  label?: string;
  title: ReactNode;
  detail?: ReactNode;
  icon: IconType;
  /** Icon on top and wrapping text, for narrow tiles laid out in a row. */
  stacked?: boolean;
}) {
  if (stacked) {
    return (
      <Link
        href={href}
        className="group flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-4 transition-[border-color,background-color,box-shadow] duration-200 hover:border-[#C9D99A] hover:bg-[#F7FAEC] hover:shadow-[0_18px_44px_rgba(11,11,12,.06)]">
        <span className="flex items-start justify-between gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
            <Icon className="size-[18px]" />
          </span>
          <ArrowUpRight className="size-4 shrink-0 text-faint transition-[color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-olive" />
        </span>
        <span className="min-w-0">
          {label ? <span className="block text-xs font-semibold text-muted">{label}</span> : null}
          <span className={cn("block break-words text-sm font-bold leading-snug text-body", label && "mt-0.5")}>{title}</span>
          {detail ? <span className="mt-0.5 block break-words text-xs text-muted">{detail}</span> : null}
        </span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="group flex min-w-0 items-center gap-3.5 rounded-2xl border border-line bg-surface p-4 transition-[border-color,background-color,box-shadow] duration-200 hover:border-[#C9D99A] hover:bg-[#F7FAEC] hover:shadow-[0_18px_44px_rgba(11,11,12,.06)]">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        {label ? <span className="block text-xs font-semibold text-muted">{label}</span> : null}
        <span className={cn("block truncate text-sm font-bold text-body", label && "mt-0.5")}>{title}</span>
        {detail ? <span className="mt-0.5 block truncate text-xs text-muted">{detail}</span> : null}
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-faint transition-[color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-olive" />
    </Link>
  );
}

/** Empty state inside a card (tables with no rows). */
export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="grid min-h-28 place-items-center p-6 text-center text-[13px] text-muted">{children}</div>;
}

/** Fallback shown by the record routes when the database is not configured. */
export function DatabaseRequired({
  title = "Database connection required",
  description,
}: {
  title?: string;
  description: string;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-6 text-body">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <VayaLogo tone="light" size="sm" />
        </div>
        <div className="rounded-3xl border border-line bg-surface p-8 text-center shadow-[0_1px_2px_rgba(11,11,12,.04)]">
          <span aria-hidden="true" className="mx-auto grid size-12 place-items-center rounded-2xl bg-lime-soft text-olive">
            <Database className="size-5" />
          </span>
          <h1 className="mt-5 text-xl font-extrabold tracking-[-.03em]">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
          <Link href="/admin" className={buttonVariants({ size: "lg", className: "mt-6" })}>
            <ArrowLeft />
            Back to CRM
          </Link>
        </div>
      </div>
    </main>
  );
}

/**
 * Admin sign-in / password screens: an ink photo panel with the Volt statement on the left
 * (a band on top on mobile), the form card on the canvas on the right.
 */
export function AdminAuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-body lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-4 lg:p-4">
      <aside
        data-surface="ink"
        className="relative isolate overflow-hidden rounded-b-[32px] bg-ink text-on-ink lg:sticky lg:top-4 lg:h-[calc(100svh-2rem)] lg:min-h-[620px] lg:rounded-[32px]">
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <Image
            src="/images/journey-hero.png"
            alt=""
            fill
            sizes="(min-width: 1024px) 52vw, 100vw"
            loading="eager"
            className="object-cover object-[72%_50%]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,12,.78)_0%,rgba(11,11,12,.42)_34%,rgba(11,11,12,.72)_62%,rgba(11,11,12,.96)_100%)]" />
        </div>
        <div className="flex h-full flex-col justify-between gap-9 px-5 pb-16 pt-5 sm:px-8 lg:p-12">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" aria-label="Vaya home" className="rounded-xl">
              <VayaLogo />
            </Link>
            <Badge variant="lime" className="tracking-[.12em]">
              ADMIN
            </Badge>
          </div>

          <div>
            <p className="font-display text-[56px] sm:text-[76px] lg:text-[length:clamp(84px,7.4vw,124px)]">
              Keep
              <br />
              <span className="text-lime">Vaya</span>
              <br />
              moving
            </p>
            <div className="hidden lg:block">
              <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-ink-line bg-ink/60 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[.12em] text-on-ink-muted backdrop-blur-sm">
                <ShieldCheck className="size-3.5 text-lime" />
                Protected workspace
              </div>
              <p className="mt-4 max-w-md text-lg font-bold leading-snug tracking-[-.02em] text-on-ink">
                Vaya operations, in one secure workspace.
              </p>
              <p className="mt-2 max-w-md text-sm leading-6 text-on-ink-muted">
                Manage drivers, trips, bookings, passengers, payments and safety cases from the Admin CRM.
              </p>
              <p className="mt-8 text-[11px] text-on-ink-muted/80">Authentication powered by Neon Auth.</p>
            </div>
          </div>
        </div>
      </aside>

      <main className="relative z-10 -mt-9 px-4 pb-10 sm:px-6 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:px-8 lg:py-10">
        <div className="mx-auto w-full max-w-[460px] rounded-[28px] border border-line bg-surface p-6 shadow-[0_18px_44px_rgba(11,11,12,.08)] sm:p-9">
          {children}
        </div>
      </main>
    </div>
  );
}

/** Small header used at the top of the auth form cards. */
export function AuthCardHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: IconType;
  title: ReactNode;
  description: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-2xl bg-lime-soft text-olive">
          <Icon className="size-[18px]" />
        </span>
        <span className="eyebrow text-olive">Admin console</span>
      </div>
      <h1 className="mt-5 text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] text-body sm:text-[30px]">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
    </div>
  );
}

/** Muted back link at the top of an auth card. */
export function AuthBackLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "mb-6 inline-flex items-center gap-1.5 text-[13px] font-bold text-muted transition-colors duration-200 hover:text-olive",
        className
      )}>
      <ArrowLeft className="size-4" />
      {children}
    </Link>
  );
}

/** Eye toggle inside a password field. */
export const passwordToggleClass =
  "absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors duration-200 hover:bg-line/70 hover:text-body";
