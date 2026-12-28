import { Line } from '@/components/Line';
import { Pass } from '@/components/Pass';
import { paper, stops, type Stop } from '@/content';

export default function Home() {
  const work: (Pick<Stop, 'when' | 'place' | 'title' | 'text'> & { link?: string })[] = stops.filter((stop) => stop.screen).reverse();
  work.splice(work.findIndex((stop) => stop.place === 'Indian Institute of Science'), 0, paper);
  return (
    <>
      <Line />
      <main id="work">
        <h2>My work, on one page</h2>
        <ul className="rows">
          {work.map((stop) => (
            <li key={stop.place}>
              <p className="year">{stop.when}</p>
              <h3>{stop.place}</h3>
              <div>
                <p className="what">{stop.title}</p>
                <p>{stop.text}</p>
                {stop.link && (
                  <p className="more">
                    <a href={stop.link}>Read about the paper</a>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </main>
      <footer id="contact">
        <h2>That’s my line so far. Say hello.</h2>
        <Pass />
      </footer>
    </>
  );
}
