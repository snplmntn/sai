import { EDUCATION, SKILLS } from "@/lib/portfolio";

export function Skills() {
  return (
    <section id="skills" className="bg-paper py-24 md:py-36">
      <div className="wrap">
        <h2 className="title-xl">Skills</h2>

        <dl className="mt-14 md:mt-20">
          {SKILLS.map((row) => (
            <div
              key={row.category}
              className="grid gap-3 border-t border-line py-6 md:grid-cols-[minmax(0,3fr)_minmax(0,9fr)] md:gap-10"
            >
              <dt className="label-mono pt-1.5">{row.category}</dt>
              <dd className="flex flex-wrap gap-2">
                {row.items.map((s) => (
                  <span key={s} className="rounded-[8px] border border-line px-3 py-1.5 text-[15px] font-medium">
                    {s}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>

        <h3 className="title-lg mt-24 md:mt-32">Education</h3>
        <ul className="mt-10">
          {EDUCATION.map((e) => (
            <li
              key={e.id}
              data-sai-target={e.id}
              className="grid gap-2 border-t border-line py-8 md:grid-cols-[minmax(0,3fr)_minmax(0,9fr)] md:gap-10"
            >
              <div className="flex flex-col gap-1">
                <p className="label-mono">{e.period}</p>
                <p className="label-mono">{e.place}</p>
              </div>
              <div>
                <p className="text-[22px] font-semibold leading-tight tracking-[-0.03em]">{e.school}</p>
                <p className="mt-1 text-[16px] text-mute">{e.program}</p>
                <p className="mt-3 text-[15px] text-ink">{e.notes.join(" · ")}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
