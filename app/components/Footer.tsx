import { useEffect, useState } from "react";
import { site } from "~/data/site";
import { Dots } from "./Dots";

const istFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Kolkata",
});

/** Live clock in IST; the prerendered HTML shows only the zone until hydration. */
function LocalTime() {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setTime(istFormat.format(new Date()));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  return <span>{time ? `${time} IST` : "IST"} in India</span>;
}

export function Footer() {
  const [year, setYear] = useState(2026);
  useEffect(() => setYear(new Date().getFullYear()), []);

  return (
    <footer className="footer">
      <Dots />
      <div className="footer__row">
        <span>
          © {year} {site.name}
        </span>
        <span className="footer__time">
          <LocalTime />
        </span>
      </div>
    </footer>
  );
}
