import { ArrowUpRight } from "lucide-react";
import { EXPERIENCE } from "@/lib/portfolio";
import { Emphasis } from "@/lib/emphasis";

export function Experience() {
  return (
    <section id="experience" className="bg-paper py-24 md:py-36">
      <div className="wrap">
        <h2 className="title-xl">Experience</h2>

        <ol className="mt-14 md:mt-20">
          {EXPERIENCE.map((job) => (
            <li
              key={job.id}
              data-sai-target={job.id}
              className="grid gap-4 border-t border-line py-10 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] md:gap-10 md:py-12"
            >
              <div className="flex flex-col gap-1">
                <h3 className="text-[22px] font-semibold tracking-[-0.03em]">
                  {job.link ? (
                    <a
                      href={job.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                    >
                      {job.company}
                      <ArrowUpRight className="size-4 text-mute" aria-hidden />
                    </a>
                  ) : (
                    job.company
                  )}
                </h3>
                <p className="text-[15px] text-mute">{job.role}</p>
                <p className="label-mono mt-1">{job.period}</p>
              </div>

              <div className="max-w-[70ch]">
                <p className="text-[clamp(1.375rem,2.4vw,1.875rem)] leading-[1.2] tracking-[-0.025em] text-ink">
                  <Emphasis text={job.outcome} />
                </p>
                <ul className="mt-5 flex flex-col gap-3 text-[16px] leading-[1.6] text-mute">
                  {job.highlights.map((h) => (
                    <li key={h} className="relative pl-5 before:absolute before:left-0 before:top-[0.8em] before:h-px before:w-2.5 before:bg-mute">
                      <Emphasis text={h} />
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
