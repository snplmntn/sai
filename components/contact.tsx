import { Calendar, FileText, Github, Linkedin, Mail } from "lucide-react";
import { LINKS, PERSON } from "@/lib/portfolio";

const SECONDARY = [
  { label: "Résumé", href: LINKS.resume, icon: FileText, download: LINKS.resumeFileName },
  { label: "GitHub", href: LINKS.github, icon: Github },
  { label: "LinkedIn", href: LINKS.linkedin, icon: Linkedin },
  { label: "Book a call", href: LINKS.calendly, icon: Calendar },
];

export function Contact({ visual }: { visual?: React.ReactNode }) {
  return (
    <section id="contact" className="relative bg-paper pt-24 md:pt-36">
      <div className="wrap grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h2 className="title-xl max-w-[11ch]">Have an agent in mind?</h2>
          <p className="mt-6 max-w-[40ch] text-[18px] leading-[1.55] text-mute">
            I&apos;m open to new opportunities. I usually reply within 24 hours.
          </p>

          <a
            href={`mailto:${LINKS.email}`}
            className="mt-10 inline-flex min-h-14 max-w-full items-center gap-3 rounded-[12px] bg-ink px-6 text-[17px] font-semibold text-paper transition-colors hover:bg-black dark:hover:bg-white"
          >
            <Mail className="size-5 shrink-0" aria-hidden />
            <span className="truncate">{LINKS.email}</span>
          </a>

          <ul className="mt-4 flex flex-wrap gap-2">
            {SECONDARY.map(({ label, href, icon: Icon, download }) => (
              <li key={label}>
                <a
                  href={href}
                  {...(download
                    ? { download }
                    : { target: "_blank", rel: "noreferrer" })}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line px-4 text-[15px] font-medium transition-colors hover:border-ink"
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        {visual ? <div className="h-[300px] min-w-0 sm:h-[440px]">{visual}</div> : null}
      </div>

      <footer className="wrap mt-24 border-t border-line py-8 md:mt-36">
        <p className="label-mono">
          &copy; {new Date().getFullYear()} {PERSON.name}
        </p>
      </footer>
    </section>
  );
}
