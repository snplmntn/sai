import Image from "next/image";
import { PERSON } from "@/lib/portfolio";
import { Emphasis } from "@/lib/emphasis";

// Light dots on the dark paper, same crop as PERSON.portrait.
const PORTRAIT_DARK = "/portrait-halftone-dark.png";

export function About() {
  return (
    <section id="about" className="bg-paper py-24 md:py-36">
      <div className="wrap grid gap-10 md:grid-cols-[320px_minmax(0,1fr)] md:gap-16 lg:gap-24">
        {/* Both halftones ship; CSS shows the one for the theme, so there is no flash on load. */}
        <div className="w-full max-w-[320px]">
          <Image
            src={PERSON.portrait}
            alt={PERSON.portraitAlt}
            width={320}
            height={320}
            sizes="320px"
            className="aspect-square w-full dark:hidden"
          />
          <Image
            src={PORTRAIT_DARK}
            alt={PERSON.portraitAlt}
            width={320}
            height={320}
            sizes="320px"
            className="hidden aspect-square w-full dark:block"
          />
        </div>

        <div className="flex flex-col">
          <h2 className="title-lg max-w-[14ch]">Building software with purpose and impact.</h2>
          <p className="mt-8 max-w-[62ch] text-[18px] leading-[1.6] text-mute">
            <Emphasis text={PERSON.about} />
          </p>
          <dl className="mt-10 grid max-w-[62ch] gap-x-10 gap-y-4 border-t border-line pt-6 sm:grid-cols-2">
            <div>
              <dt className="label-mono">Based in</dt>
              <dd className="mt-1 text-[16px] font-medium">{PERSON.location}</dd>
            </div>
            <div>
              <dt className="label-mono">Status</dt>
              <dd className="mt-1 text-[16px] font-medium">{PERSON.status}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
