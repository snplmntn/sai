"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { SoundToggle } from "@/components/sound-toggle";
import { LINKS, PERSON, SECTIONS } from "@/lib/portfolio";
import { smoothScrollTo } from "@/lib/utils";

const NAV = SECTIONS.filter((s) => s.nav);

// The bar is white and blends with `difference`, so it reads as the inverse of whatever is
// under it: black on light paper, white on dark paper, the agents section and the 3D hero.
// The Résumé button and theme toggle are white inside the blend layer for the same reason.
export function Navbar() {
  const [open, setOpen] = useState(false);

  const go = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    smoothScrollTo(e, href);
    setOpen(false);
  };

  return (
    <>
      {/* Blurs page text passing under the bar so the blended name and links stay legible. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-16 backdrop-blur-md [mask-image:linear-gradient(to_bottom,black_70%,transparent)]"
      />
      <header className="fixed inset-x-0 top-0 z-50 text-white mix-blend-difference">
        <nav aria-label="Main" className="wrap flex h-16 items-center justify-between gap-6">
          <a
            href="#top"
            onClick={(e) => go(e, "#top")}
            className="-mx-2 flex min-h-11 items-center px-2 text-[17px] font-semibold tracking-[-0.03em]"
          >
            {PERSON.name}
          </a>

          <div className="hidden items-center gap-1 md:flex">
            {NAV.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                onClick={(e) => go(e, `#${s.id}`)}
                className="flex min-h-11 items-center px-3 text-[15px] font-medium opacity-80 transition-opacity hover:opacity-100"
              >
                {s.label}
              </a>
            ))}
            <SoundToggle className="ml-1" />
            <ThemeToggle />
            <a
              href={LINKS.resume}
              download={LINKS.resumeFileName}
              className="ml-2 flex min-h-10 items-center rounded-[10px] bg-white px-4 text-[15px] font-semibold text-black"
            >
              Résumé
            </a>
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="-mr-2.5 flex size-11 items-center justify-center md:hidden"
          >
            <Menu className="size-6" aria-hidden />
          </button>
        </nav>
      </header>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="top" showCloseButton={false} aria-describedby={undefined} className="gap-0 border-line pb-6 shadow-none">
          <div className="wrap flex h-16 items-center justify-between">
            <SheetTitle className="text-[17px] font-semibold tracking-[-0.03em]">{PERSON.name}</SheetTitle>
            <div className="-mr-2.5 flex items-center">
              <SoundToggle />
              <ThemeToggle />
              <SheetClose aria-label="Close menu" className="flex size-11 items-center justify-center">
                <X className="size-6" aria-hidden />
              </SheetClose>
            </div>
          </div>
          <nav aria-label="Mobile" className="wrap flex flex-col">
            {NAV.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                onClick={(e) => go(e, `#${s.id}`)}
                className="flex min-h-14 items-center border-b border-line text-[28px] font-semibold tracking-[-0.04em]"
              >
                {s.label}
              </a>
            ))}
            <a
              href={LINKS.resume}
              download={LINKS.resumeFileName}
              className="mt-6 flex min-h-12 items-center justify-center rounded-[10px] bg-ink text-[16px] font-semibold text-paper"
            >
              Résumé
            </a>
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}
