import { journey } from "~/data/profile";

export function Journey() {
  return (
    <section id="journey" className="block" aria-labelledby="journey-h">
      <h2 id="journey-h" className="label">
        Journey
      </h2>
      <ol className="journey">
        {journey.map((item) => (
          <li key={item.title + item.years}>
            <div className="journey__head">
              <h3>
                {item.title}
                {item.org && (
                  <>
                    ,{" "}
                    <a className="ilink" href={item.org.url} target="_blank" rel="noreferrer">
                      {item.org.name}
                    </a>
                  </>
                )}
              </h3>
              <span className="journey__year">{item.years}</span>
            </div>
            {item.description && <p>{item.description}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
