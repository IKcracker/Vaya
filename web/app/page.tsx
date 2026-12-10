import { Hero } from "@/components/marketing/hero";
import { ProductSections } from "@/components/marketing/product-sections";
import { SiteHeader } from "@/components/marketing/site-header";
import { MotionObserver } from "@/components/marketing/motion-observer";

export default function Home() {
  return (
    <>
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-full bg-lime px-4 py-2.5 text-[13px] font-bold text-on-lime shadow-[0_10px_30px_rgba(11,11,12,.25)] transition-transform focus:translate-y-0">
        Skip to main content
      </a>
      <MotionObserver />
      <SiteHeader />
      <main id="main-content" className="min-h-screen bg-canvas text-body">
        <Hero />
        <ProductSections />
      </main>
    </>
  );
}
