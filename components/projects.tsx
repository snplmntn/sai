import { ArrowUpRight } from "lucide-react";
import { PROJECTS } from "@/lib/portfolio";
import { cn } from "@/lib/utils";
import { Legible } from "@/lib/emphasis";

// The page wraps this in <section id="projects">, after the 3D scene.
export function ProjectCards() {
  return (
    <div className="wrap py-24 md:py-36">
      <h2 className="title-xl">The builds</h2>

      <ul className="mt-14 grid gap-4 md:mt-20 md:grid-cols-2 lg:grid-cols-3">
        {PROJECTS.map((p) => (
          <li
            key={p.id}
            data-sai-target={p.id}
            className="relative flex flex-col rounded-[14px] border border-line bg-paper p-6 md:p-7"
          >
            <span
              data-win={p.win ? "" : undefined}
              className={cn(
                "relative z-10 inline-flex min-h-8 w-fit items-center rounded-full border-[1.5px] px-3 text-[14px] font-semibold",
                p.win ? "border-rosso text-rosso" : "border-ink text-ink",
              )}
            >
              {p.result}
            </span>

            <h3 className="mt-6 text-[26px] font-semibold leading-[1.1] tracking-[-0.035em]">
              {p.link ? (
                <a
                  href={p.link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-start gap-1 after:absolute after:inset-0 after:rounded-[14px] hover:underline underline-offset-4"
                >
                  <Legible text={p.title} />
                  <ArrowUpRight className="mt-1 size-5 shrink-0 text-mute" aria-hidden />
                </a>
              ) : (
                p.title
              )}
            </h3>
            <p className="label-mono mt-2">{p.date}</p>
            <p className="mt-4 text-[15px] leading-[1.6] text-mute">
              <Legible text={p.desc} />
            </p>

            <ul aria-label="Stack" className="mt-auto flex flex-wrap gap-1.5 pt-6">
              {p.stack.map((s) => (
                <li key={s} className="label-mono rounded-[6px] border border-line px-2 py-1">
                  {s}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
