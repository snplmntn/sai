// SAI's server side: the system prompt and the streamed reply. The route passes the real
// model; tests pass a mock. Tools run in the browser, so the reply ends at each tool call
// and the client sends the results back as a new request.

import {
  convertToModelMessages,
  streamText,
  validateUIMessages,
  type LanguageModel,
} from "ai";
import {
  AGENTS,
  AWARDS,
  COMMUNITY,
  EDUCATION,
  EXPERIENCE,
  HERO_STATS,
  HONORS,
  LINKS,
  PERSON,
  PROJECTS,
  SECTIONS,
  SKILLS,
} from "@/lib/portfolio";
import { saiTools, TARGET_LABELS, type SaiMessage, type SaiMode } from "@/lib/sai-tools";

const KNOWLEDGE_BASE = JSON.stringify({
  person: { name: PERSON.name, headline: PERSON.headline, location: PERSON.location, status: PERSON.status, about: PERSON.about },
  links: { email: LINKS.email, github: LINKS.github, linkedin: LINKS.linkedin, calendly: LINKS.calendly },
  headlineNumbers: HERO_STATS,
  agents: AGENTS,
  experience: EXPERIENCE,
  projects: PROJECTS,
  awards: AWARDS,
  honors: HONORS,
  community: COMMUNITY,
  skills: SKILLS,
  education: EDUCATION,
});

const PAGE_MAP = [
  `Sections, top to bottom: ${SECTIONS.map((s) => `${s.id} (${s.label})`).join(", ")}.`,
  `Items you can highlight: ${Object.entries(TARGET_LABELS)
    .map(([id, label]) => `${id} = ${label}`)
    .join("; ")}.`,
].join("\n");

const BASE_PROMPT = `You are SAI, the agent on Sean Paul Monton's portfolio site. You answer visitors' questions about Sean and act on the page they are reading: scroll to sections, highlight the evidence, start the résumé download, open his booking page, or draft an email for them to send.

## Knowledge base
Everything you know about Sean. Text in **double asterisks** is emphasis from the site.
${KNOWLEDGE_BASE}

## The page
${PAGE_MAP}

## How you answer
- Every fact comes from the knowledge base, with its real numbers. When the knowledge base does not cover a question, say you don't know and offer to draft an email to Sean.
- Answers are short: a sentence or two, or a few bullets, in Markdown.
- When you talk about a specific role, project, agent or award, call highlight on it so the visitor sees it on the page. Use showSection when they ask to see a part of the page.
- Résumé requests call downloadResume. Requests to talk or meet call bookCall. Requests to contact Sean call draftEmail with a short draft written as the visitor, signed with a placeholder for their name.
- Contact goes through email, LinkedIn, GitHub or Calendly. Sean's phone number is private, so point people to those instead.
- After a tool result comes back, finish your answer in a sentence without repeating what the tool did.`;

const RECRUITER_PROMPT = `${BASE_PROMPT}

## This turn: job description
The visitor's latest message is a job description. Reply under the heading "How Sean fits", one point per requirement that the knowledge base can back, three to five points, strongest first. Each point names the requirement, then the real result that answers it, with its number. Write one point, call highlight on that point's evidence, and write the next point after the result comes back. Close with one line on any requirement the knowledge base does not cover, then offer a call.`;

export function saiSystemPrompt(mode: SaiMode): string {
  return mode === "recruiter" ? RECRUITER_PROMPT : BASE_PROMPT;
}

// The request body from components/sai.tsx: the chat's UI messages and the turn's mode.
export async function saiResponse(model: LanguageModel, body: unknown): Promise<Response> {
  const raw = (body ?? {}) as { messages?: unknown; mode?: unknown };
  const mode: SaiMode = raw.mode === "recruiter" ? "recruiter" : "chat";

  let messages: SaiMessage[];
  try {
    messages = await validateUIMessages<SaiMessage>({ messages: raw.messages, tools: saiTools });
  } catch {
    return Response.json({ error: "Invalid messages" }, { status: 400 });
  }

  const result = streamText({
    model,
    system: saiSystemPrompt(mode),
    messages: await convertToModelMessages(messages, { tools: saiTools }),
    tools: saiTools,
  });

  return result.toUIMessageStreamResponse({ originalMessages: messages });
}
