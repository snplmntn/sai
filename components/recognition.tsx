import { Cloud, Code, Globe, Trophy, type LucideIcon } from "lucide-react";
import { AWARDS, COMMUNITY, HONORS, type Award, type Role } from "@/lib/portfolio";
import { Legible } from "@/lib/emphasis";

const ICONS: Record<Role["icon"], LucideIcon> = { Globe, Cloud, Trophy, Code };

function AwardList({ title, items }: { title: string; items: Award[] }) {
  return (
    <div>
      <h3 className="text-[22px] font-semibold tracking-[-0.03em]">{title}</h3>
      <ul className="mt-6">
        {items.map((a) => (
          <li
            key={a.id}
            data-sai-target={a.id}
            data-win={a.win ? "" : undefined}
            className="flex gap-4 border-t border-line py-5"
          >
            <span
              aria-hidden
              className={a.win ? "mt-[0.45em] size-2.5 shrink-0 rounded-full bg-rosso" : "mt-[0.45em] size-2.5 shrink-0 rounded-full border border-mute"}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
              <div className="min-w-0">
                <p className={a.win ? "text-[17px] font-semibold text-rosso" : "text-[17px] font-semibold"}><Legible text={a.title} /></p>
                <p className="text-[15px] text-mute">{a.issuer}</p>
              </div>
              <p className="label-mono shrink-0">{a.date}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RoleList({ title, items }: { title: string; items: Role[] }) {
  return (
    <div>
      <h4 className="label-mono">{title}</h4>
      <ul className="mt-3">
        {items.map((r) => {
          const Icon = ICONS[r.icon];
          return (
            <li key={`${r.org}-${r.role}`} className="flex gap-4 border-t border-line py-4">
              <Icon className="mt-0.5 size-5 shrink-0 text-mute" aria-hidden />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold">{r.role}</p>
                  <p className="text-[15px] text-mute">{r.org}</p>
                </div>
                <p className="label-mono shrink-0">{r.period}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Recognition() {
  return (
    <section id="recognition" className="bg-paper py-24 md:py-36">
      <div className="wrap">
        <h2 className="title-xl">Recognition</h2>

        <div className="mt-14 grid gap-14 md:mt-20 lg:grid-cols-2 lg:gap-16">
          <AwardList title="Awards" items={AWARDS} />
          <AwardList title="Honors" items={HONORS} />
        </div>

        <h3 className="title-lg mt-24 md:mt-32">Community</h3>
        <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-16">
          <RoleList title="Active" items={COMMUNITY.active} />
          <RoleList title="Past" items={COMMUNITY.past} />
        </div>
      </div>
    </section>
  );
}
