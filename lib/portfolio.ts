// The one source of truth for the portfolio's content. The page sections, the 3D scenes
// and SAI (the chat agent) all read from here. Text wrapped in **double asterisks** is
// rendered bold by the sections; SAI receives it as-is.

export type SectionId =
  | "top"
  | "agents"
  | "experience"
  | "projects"
  | "recognition"
  | "skills"
  | "about"
  | "contact";

// Page order, top to bottom. Nav shows the ones with `nav: true`.
export const SECTIONS: { id: SectionId; label: string; nav: boolean }[] = [
  { id: "top", label: "Home", nav: false },
  { id: "agents", label: "Agents", nav: true },
  { id: "experience", label: "Experience", nav: true },
  { id: "projects", label: "Projects", nav: true },
  { id: "recognition", label: "Recognition", nav: false },
  { id: "skills", label: "Skills", nav: false },
  { id: "about", label: "About", nav: true },
  { id: "contact", label: "Contact", nav: true },
];

export const PERSON = {
  name: "Sean Paul Monton",
  headline:
    "Founding Software Engineer at Amplify. I build AI agents, and the systems Kalinga Spa and Laundry King MNL run on.",
  location: "Pasay City, Philippines",
  status: "Open to speaking",
  about:
    "I co-founded Kalinga Spa and Laundry King MNL, and right now I am the Founding Software Engineer at Amplify, while I am still finishing my Bachelor of Science in Computer Science at the Polytechnic University of the Philippines as an SM Foundation Scholar. It is a lot to hold at the same time, and I think that is really where I learn the most.",
  portrait: "/portrait-halftone.png",
  portraitAlt: "Sean Paul Monton in his graduation toga",
} as const;

export const LINKS = {
  email: "snplmntn@gmail.com",
  // /cv serves the PDF as a download named resumeFileName (next.config.ts sets the same name)
  resume: "/cv",
  resumeFileName: "Sean Paul Monton CV.pdf",
  github: "https://github.com/snplmntn",
  linkedin: "https://www.linkedin.com/in/snplmntn",
  calendly: "https://calendly.com/2136seanpaul/30min",
} as const;

// Hero numbers. Each label says the result came from Sean's work.
export const HERO_STATS = [
  { value: "$42K+", label: "revenue through platforms I built" },
  { value: "13,000+", label: "orders and bookings run on my systems" },
  { value: "1,800+ hrs", label: "of manual work I automate away every month" },
] as const;

// The hero scene's copy. "\n" is a line break the scene keeps.
export const HERO_COPY = {
  mark: "AUTOPILOT",
  agents: {
    title: "Agents that ship\non their own.",
    sub: "Mia, a 72-tool MCP server, and Autopilot, which publishes only after LLM judges pass the work.",
  },
  cut: { title: "Agents in\nproduction.", sub: "Three at Amplify, and one answering on this site." },
} as const;

export type Agent = { id: string; tag: string; name: string; body: string };
export const AGENTS: Agent[] = [
  {
    id: "agent-mia",
    tag: "AMPLIFY · IN-APP AGENT",
    name: "Mia",
    body: "Runs Amplify from chat: turns an idea, photo or link into a finished post, remixes trends, replies to comments, and changes brand, calendar and Autopilot settings.",
  },
  {
    id: "agent-mcp",
    tag: "AMPLIFY · 72 TOOLS",
    name: "MCP server",
    body: "Content, scheduling, creators, credits and billing as 72 tools, with OAuth, per-user permissions, credit checks and audit logs, so outside AI agents can run Amplify directly.",
  },
  {
    id: "agent-autopilot",
    tag: "AMPLIFY · HANDS-OFF",
    name: "Autopilot",
    body: "Researches trends, then writes and publishes posts without the user, gated by LLM judges that check copy, plans and likeness swaps before anything ships.",
  },
];

// The Agents scene's copy, and each agent's short role on its orbit tag.
export const AGENTS_COPY = {
  mark: "IN ORBIT",
  server: {
    title: "One server.\n72 tools.",
    body: "The remote MCP server behind Amplify: content, scheduling, creators, credits and billing, with OAuth, per-user permissions and audit logs.",
  },
  constellation: "A constellation of agents, all on one system.",
  heading: "Agents in production.",
} as const;
export const AGENT_ROLES: Record<string, string> = {
  "agent-mia": "in-app agent",
  "agent-mcp": "72 tools",
  "agent-autopilot": "LLM-judged publishing",
};

export type Experience = {
  id: string;
  company: string;
  role: string;
  period: string;
  link?: string;
  outcome: string;
  highlights: string[];
};
export const EXPERIENCE: Experience[] = [
  {
    id: "exp-kalinga",
    company: "Kalinga Spa",
    role: "Co-Founder, Lead Full Stack Developer",
    period: "June 2026 – Present",
    link: "https://kalingaspa.com/",
    outcome: "Runs the whole business: **$35.8K revenue, 2,212 bookings, $10K/month**.",
    highlights: [
      "Shipped the Go/PostgreSQL platform now running the whole business: **$35,800 revenue** over **2,212 bookings** and **4,385 service hours** since launch, at a **$10,000/month** run rate.",
      "Replaced spreadsheet payouts with automated commission splits, wallets and payroll, reconciling **$13,500** in therapist earnings against **$22,400** profit across **4,470 ledger records** with zero manual computation.",
    ],
  },
  {
    id: "exp-amplify-founding",
    company: "Amplify",
    role: "Founding Software Engineer",
    period: "May 2026 – Present",
    link: "https://withamplify.ai/",
    outcome: "Shipped v1 in **6 weeks**, wrote **76% of 4,800 commits**, replaced a 7-person manual workflow.",
    highlights: [
      "Primary engineer on the self-serve product that replaced the agency service: shipped the first version in **6 weeks** and wrote **76% of 4,800 commits**, automating the workflow **7 operators** ran by hand so the business scales without hiring.",
      "Built **Mia**, a **72-tool MCP server** and **Autopilot**, the agents that run Amplify. See them in the Agents section.",
    ],
  },
  {
    id: "exp-nummeals",
    company: "Nummeals",
    role: "Software Engineer Intern",
    period: "April 2026 – August 2026",
    link: "https://www.nummeals.com/",
    outcome: "**38,773 deliveries** across **33 riders**, routing automated.",
    highlights: [
      "Automated rider routing across **33 riders** and **27 delivery areas**: 25 assignment rules replacing a manual spreadsheet, **603 reassignments** processed, preview and one-click rollback on every run.",
      "Shipped the rider delivery app across **38,773 delivery stops** and **2,904 rider-days**: offline stop list, proof-of-delivery photos, and idempotent replay so no stop double-posts on reconnect.",
      "Secured the operations console for **14 staff** over **11,414 orders** and **3,486 customers**: role-based permissions enforced at the database row level, across **42 API endpoints**.",
    ],
  },
  {
    id: "exp-amplify-intern",
    company: "Amplify",
    role: "Software Engineer Intern",
    period: "February 2026 – May 2026",
    link: "https://withamplify.ai/",
    outcome: "**8,647 posts in 30 days, 5.3M views**, **1,800+ hours/month** automated.",
    highlights: [
      "Scaled the content engine to **120 accounts** across **5 client brands**: **8,647 posts in 30 days** (288/day), **5.3M views**, **33,000+ followers**, a **162,000-view** top post.",
      "Copy Photo and automated compliance QA: **1,800+ operator hours a month** handed to software. Copy Photo, the platform's most-used feature, turns a viral photo into an on-brand persona shot in **2 minutes instead of 10** (~1,150 hours/month).",
      "Automated compliance QA on all **8,647 monthly posts**, cutting review from **5 minutes to 30 seconds** (~650 hours/month) across 11 blocking prescription-medicine and ad-disclosure checks.",
    ],
  },
  {
    id: "exp-laundryking",
    company: "Laundry King MNL",
    role: "Co-Founder, Lead Full Stack Developer",
    period: "July 2025 – Present",
    link: "https://laundrykingmnl.com/",
    outcome: "**$6,700+ revenue**, **300+ customers**.",
    highlights: [
      "Solely architected, built and deployed a highly available REST API in MERN with TypeScript, with AWS S3 for secure storage and **100% backend test coverage**.",
      "Enabled **$6,700+ in revenue** with an order management system for **80+ weekly active users** and **300+ customers**.",
    ],
  },
  {
    id: "exp-freelance",
    company: "Freelance",
    role: "Full Stack Mobile & Web Developer",
    period: "January 2024 – Present",
    outcome: "AI matching and computer vision for two clients.",
    highlights: [
      "Moss Manila: a MERN collaboration platform with Socket.IO messaging and a Node.js AI matching engine using vector-based semantic search, cutting project specification time by **25%**.",
      "Baobab Vision: a Flutter app using Google ML Kit for real-time face shape analysis and OpenAI for personalized eyewear recommendations.",
    ],
  },
];

export type Project = {
  id: string;
  title: string;
  result: string; // shown first, in red when `win`
  win: boolean;
  role: string;
  date: string;
  desc: string;
  stack: string[];
  link?: string;
  blockTag: string; // short tag on the 3D block the robot arm catches
};
export const PROJECTS: Project[] = [
  {
    id: "proj-uxie",
    title: "Uxie",
    result: "Champion",
    win: true,
    role: "Full Stack Developer",
    date: "October 2026",
    desc: "Champion of the Codex × UX+AI Hackathon. An AI usability preflight: up to five simulated visitors, each an AI agent in a real browser with real limits (200% zoom, touch-only phone, keyboard and screen reader only), try one goal and return a score, top fixes and a fix prompt per issue. Built in 6 hours with OpenAI Codex.",
    stack: ["AI Agents", "Playwright", "Next.js", "Hono"],
    link: "https://uxie.netlify.app/",
    blockTag: "Champion",
  },
  {
    id: "proj-ticktrack",
    title: "TickTrack",
    result: "1st Runner Up",
    win: true,
    role: "Full Stack Developer (Team CoolPals)",
    date: "December 2025",
    desc: "1st Runner Up at the PMAX-EMAX Innovation Expo. A working AI-powered operational communication prototype, built in under 2 hours against industry veterans.",
    stack: ["AI Native", "Rapid Prototyping", "Next.js"],
    blockTag: "1st runner up",
  },
  {
    id: "proj-ainay",
    title: "AInay & MedicAI",
    result: "3rd Place + Bounty",
    win: true,
    role: "Team Lead, Full Stack Developer",
    date: "December 2025",
    desc: "3rd Place Overall and the Clinical Assistant Bounty. AInay is an AI medication companion for seniors that checks medicines against the Philippine FDA registry and flags drug-drug and drug-food interactions; MedicAI is an AI clinical documentation assistant.",
    stack: ["MERN", "TypeScript", "Big Data"],
    link: "https://ainay.netlify.app/",
    blockTag: "3rd + bounty",
  },
  {
    id: "proj-awslms",
    title: "AWS Cloud Club PUP LMS",
    result: "300+ members",
    win: false,
    role: "Backend Developer",
    date: "November 2025",
    desc: "Built the auth and data layer for 300+ members.",
    stack: ["TypeScript", "Supabase"],
    blockTag: "300+ members",
  },
  {
    id: "proj-budgetwingman",
    title: "Budget Wingman",
    result: "24-hour build",
    win: false,
    role: "Team Lead, Full Stack Developer",
    date: "April 2025",
    desc: "Chatbot extraction logic built in a 24-hour sprint. Turns natural language into structured financial database entries.",
    stack: ["Express.js", "OpenAI", "NLP"],
    blockTag: "24-hour sprint",
  },
];

// The Projects scene: its beats in scroll order, then the numbers on the factory pull-back.
export const PROJECTS_COPY = {
  label: "PROJECTS",
  title: "I build fast, and it wins.",
  mark: "SHIPPED",
  counted: "shipped", // "03 / 05 shipped"
  cut: { title: "Off the line.", sub: "Five builds. Four awards." },
} as const;
export const PROJECT_STATS = [
  { value: "6 hrs", label: "to a championship (Uxie)" },
  { value: "<2 hrs", label: "to a podium (TickTrack)" },
  { value: "4 awards", label: "in 2025–26" },
] as const;

export type Award = { id: string; title: string; issuer: string; date: string; win: boolean };
export const AWARDS: Award[] = [
  { id: "award-uxie", title: "Champion · Uxie", issuer: "Codex × UX+AI Hackathon", date: "Oct 2026", win: true },
  { id: "award-ticktrack", title: "1st Runner Up · TickTrack", issuer: "PMAX-EMAX Innovation Expo", date: "Dec 2025", win: true },
  { id: "award-ainay", title: "3rd Place Overall · AInay", issuer: "Ship or Be Shipped Philippines", date: "Dec 2025", win: true },
  { id: "award-medicai", title: "Clinical Assistant Bounty · MedicAI", issuer: "Ship or Be Shipped Philippines", date: "Dec 2025", win: true },
];

export const HONORS: Award[] = [
  { id: "honor-presidentlister", title: "Consistent President Lister", issuer: "Polytechnic University of the Philippines", date: "2024 – Present", win: false },
  { id: "honor-smscholar", title: "SM Foundation Scholar", issuer: "SM Foundation, Inc.", date: "2024 – Present", win: false },
  { id: "honor-shs", title: "Graduated with High Honors", issuer: "PUP Senior High School", date: "2022 – 2024", win: false },
];

// `icon` names a lucide-react icon; the component maps the name to the import.
export type Role = { role: string; org: string; period: string; type: string; icon: "Globe" | "Cloud" | "Trophy" | "Code" };
export const COMMUNITY: { active: Role[]; past: Role[] } = {
  active: [
    { role: "Web Development Lead", org: "PUP Manila Microsoft Student Community", period: "Sept 2025 – Present", type: "Leadership", icon: "Globe" },
    { role: "Backend Developer", org: "AWS Cloud Club PUP", period: "Oct 2025 – Present", type: "Technical", icon: "Cloud" },
    { role: "Team Lead, Lead Dev", org: "Team CoolPals (hackathon team)", period: "Nov 2025 – Present", type: "Leadership", icon: "Trophy" },
  ],
  past: [
    { role: "Back End Developer", org: "AWS Cloud Club Philippines", period: "Oct 2024 – Aug 2025", type: "Technical", icon: "Code" },
    { role: "Junior Web Developer", org: "PUP Manila Microsoft Student Community", period: "Dec 2024 – Aug 2025", type: "Technical", icon: "Globe" },
    { role: "Senior AI Specialist", org: "AWS Cloud Club PUP", period: "Nov 2024 – Aug 2025", type: "AI/ML", icon: "Cloud" },
  ],
};

export const SKILLS: { category: string; items: string[] }[] = [
  { category: "Languages", items: ["JavaScript", "TypeScript", "Python", "Go", "C", "C++", "Java", "SQL"] },
  { category: "Frameworks", items: ["React", "Next.js", "Node.js", "Express.js", "FastAPI", "Chi", "Tailwind", "Flutter"] },
  { category: "Tools", items: ["Git", "GitHub", "Bash", "VS Code", "Postman", "Playwright"] },
  { category: "Cloud", items: ["AWS (S3, Lambda, EC2)", "Docker", "Supabase", "Firebase", "Render", "Vercel", "Netlify"] },
];

export const EDUCATION = [
  {
    id: "edu-pup",
    school: "Polytechnic University of the Philippines",
    program: "Bachelor of Science in Computer Science",
    period: "2024 – Present",
    place: "Sta. Mesa, Manila",
    notes: ["SM Foundation Scholar", "Consistent President Lister"],
  },
  {
    id: "edu-pupshs",
    school: "PUP Senior High School",
    program: "Information and Communications Technology strand",
    period: "2022 – 2024",
    place: "Sta. Mesa, Manila",
    notes: ["Graduated with High Honors"],
  },
] as const;

// Every element SAI can point at. Sections put `data-sai-target={id}` on the matching element.
export const SAI_TARGETS: string[] = [
  ...AGENTS.map((a) => a.id),
  ...EXPERIENCE.map((e) => e.id),
  ...PROJECTS.map((p) => p.id),
  ...AWARDS.map((a) => a.id),
  ...HONORS.map((h) => h.id),
  ...EDUCATION.map((e) => e.id),
];
