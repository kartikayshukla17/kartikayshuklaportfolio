import { site } from "~/data/site";
import type { ProjectId } from "~/data/projects";
import { Email } from "./Email";
import { GitHubIcon, LinkedInIcon } from "./icons";
import { PixelRipple } from "./PixelRipple";
import { RotatingRole } from "./RotatingRole";
import { Tooltip } from "./Tooltip";

function ProjectLink({ id, href, children }: { id: ProjectId; href: string; children: string }) {
  return (
    <a className="ilink" href={href} data-preview={id}>
      {children}
    </a>
  );
}

export function Intro() {
  return (
    <section id="intro" className="intro" aria-labelledby="hero-h">
      <h1 id="hero-h">
        <span className="h1-mask">
          <span className="h1-line">
            {site.name}, <RotatingRole />
          </span>
        </span>
      </h1>

      <div className="prose" data-enter-fade="">
        <p>
          I ship the whole product, from the interface down to the infrastructure. Since April 2026 I’ve been a
          full-stack developer at{" "}
          <a className="ilink" href={site.employer.url} target="_blank" rel="noreferrer">
            {site.employer.name}
          </a>
          , where I work on reliability for a live-streaming platform (diagnostics, reconnect flows, capacity
          scaling) and its cross-platform desktop client.
        </p>
        <p>
          I started in 2023 building iOS apps in Swift and SwiftUI, and learned quickly that the screen is the
          thinnest layer of a product. I wanted to own the rest: the data model, the servers and the trade-offs
          between them. So I moved down the stack, studied Information Technology at JIIT{" "}
          <span className="nowrap">(2021–2025)</span>, then
          freelanced in React, Next.js and Node.
        </p>
        <p>
          Outside work I build in public.{" "}
          <ProjectLink id="enquiry" href="#p-enquiry">Enquiry to Paid</ProjectLink> quotes a small business’s
          WhatsApp enquiries from rules the owner sets and collects the payment,{" "}
          <ProjectLink id="busbar" href="#p-busbar">busbar</ProjectLink> wires cloud providers together and proves
          it worked, and <ProjectLink id="cruxio" href="#p-cruxio">CruxIO</ProjectLink> turns crash data into a
          ranked fix list.
        </p>
        <p>Write to me about a full-time role, a freelance build or a collaboration.</p>
      </div>

      <div className="reach" data-enter-fade="">
        <a className="btn btn--primary" href="#contact">
          <PixelRipple />
          Send a message
        </a>
        <Email email={site.email} />
        <div className="reach__social">
          <Tooltip label="GitHub">
            <a className="icon-link" href={site.github} target="_blank" rel="noreferrer" aria-label="Kartikay on GitHub">
              <GitHubIcon />
            </a>
          </Tooltip>
          <Tooltip label="LinkedIn">
            <a
              className="icon-link"
              href={site.linkedin}
              target="_blank"
              rel="noreferrer"
              aria-label="Kartikay on LinkedIn"
            >
              <LinkedInIcon />
            </a>
          </Tooltip>
        </div>
      </div>
    </section>
  );
}
