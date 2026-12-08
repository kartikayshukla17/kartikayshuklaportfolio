import { projects } from "~/data/projects";
import { site } from "~/data/site";
import { ArrowRight, ArrowUpRight } from "./icons";
import { Tooltip } from "./Tooltip";

/** Where a link goes, as people read it: `cruxio.io`, `github.com/kartikayshukla17/offclock`. */
const destination = (href: string) => {
  const url = new URL(href);
  return `${url.host.replace(/^www\./, "")}${url.pathname}`.replace(/\/$/, "");
};

const products = projects.filter((p) => p.kind === "product");
const archive = projects.filter((p) => p.kind === "archive");

export function Work() {
  return (
    <section id="work" className="block" aria-labelledby="work-h">
      <h2 id="work-h" className="label">
        Products
      </h2>
      <ul className="work">
        {products.map((p) => (
          <li key={p.id} id={`p-${p.id}`}>
            <a className="work__row" href={p.href} target="_blank" rel="noreferrer" data-preview={p.id}>
              <span className="work__icon" data-tone={p.tone} aria-hidden="true">
                {p.icon ? <img src={p.icon} alt="" width={34} height={34} /> : p.title[0]}
              </span>
              <span className="work__text">
                <span className="work__name">{p.title}</span>
                <span className="work__sep" aria-hidden="true">
                  /
                </span>
                <span className="work__desc">{p.tagline}</span>
              </span>
              <Tooltip label={destination(p.href)} align="end" className="work__tip">
                <span className="work__meta">
                  {p.linkLabel} <ArrowUpRight />
                </span>
              </Tooltip>
            </a>
          </li>
        ))}
      </ul>

      <h3 id="archive-label" className="label label--sub">
        Archive
      </h3>
      <ul className="index" aria-labelledby="archive-label">
        {archive.map((p) => (
          <li key={p.id}>
            <a className="index__row" href={p.href} target="_blank" rel="noreferrer" data-preview={p.id}>
              <span className="index__name">{p.title}</span>
              <span className="index__meta">{p.indexTech}</span>
            </a>
          </li>
        ))}
      </ul>
      <a className="more" href={site.github} target="_blank" rel="noreferrer">
        See all repositories on GitHub <ArrowRight />
      </a>
    </section>
  );
}
