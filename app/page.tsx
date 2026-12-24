import { HeroRosso } from "@/components/scenes/hero-rosso";
import { AgentsOrbit } from "@/components/scenes/agents-orbit";
import { ProjectsAssembly } from "@/components/scenes/projects-assembly";
import { RossoParked } from "@/components/scenes/rosso-parked";
import { Experience } from "@/components/experience";
import { ProjectCards } from "@/components/projects";
import { Recognition } from "@/components/recognition";
import { Skills } from "@/components/skills";
import { About } from "@/components/about";
import { Contact } from "@/components/contact";
import { Sai } from "@/components/sai";
import { isHolidaySeason } from "@/lib/holiday";

// Rebuilt hourly, so the holiday dress comes and goes on its dates without a deploy.
export const revalidate = 3600;

// Page order follows lib/portfolio.ts SECTIONS: show the work first, the person second, the ask last.
export default function Home() {
  return (
    <main className="relative bg-paper text-ink">
      <HeroRosso holiday={isHolidaySeason(new Date())} />
      <AgentsOrbit />
      <Experience />
      <section id="projects" aria-label="Projects">
        <ProjectsAssembly />
        <ProjectCards />
      </section>
      <Recognition />
      <Skills />
      <About />
      <Contact visual={<RossoParked className="h-full w-full" />} />
      <Sai />
    </main>
  );
}
