'use client';

import { useEffect, useRef, useState } from 'react';
import { stops } from '@/content';
import { startLine } from '@/line/draw';

export function Line() {
  const trip = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState(0);
  const [reading, setReading] = useState(true);

  useEffect(() => {
    if (!trip.current || !canvas.current) return;
    return startLine(trip.current, canvas.current, {
      onStop: (i, near) => {
        setAt(i);
        setReading(near);
      },
      onMove: (part) => done.current?.style.setProperty('transform', `scaleX(${part})`),
    });
  }, []);

  const go = (i: number) => {
    const el = trip.current;
    if (el) window.scrollTo({ top: el.offsetTop + (i / (stops.length - 1)) * (el.offsetHeight - window.innerHeight) });
  };

  // the journey goes sideways, so the left and right keys work too
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      const el = trip.current;
      if (!way || !el || e.metaKey || e.altKey || e.ctrlKey || window.scrollY > el.offsetTop + el.offsetHeight - window.innerHeight / 2) return;
      e.preventDefault();
      go(Math.max(0, Math.min(stops.length - 1, at + way)));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [at]);

  return (
    <header id="top" className="trip" ref={trip}>
      <div className="stage">
        <canvas ref={canvas} role="img" aria-label="A journey by bus, metro, taxi, train, plane, double-decker and tram, from Bengaluru at dusk to Dublin at dawn" />
        <nav aria-label="Main">
          <a href="#top">Sai Deep K</a>
          <a href="#work">Work</a>
          <a href="#contact">Contact</a>
        </nav>
        {stops.map((stop, i) => (
          <section key={stop.label} className={`stop${i === at && reading ? ' on' : ''}${stop.screen ? '' : ' wide'}`}>
            {stop.when && (
              <p className="when">
                {stop.place && <b>{stop.place}</b>} {stop.when}
              </p>
            )}
            {i === 0 ? <h1>{stop.title}</h1> : <h2>{stop.title}</h2>}
            <p>{stop.text}</p>
            {i === 0 && (
              <button className="off" onClick={() => go(1)}>
                Scroll to set off
                <svg viewBox="0 0 16 20" aria-hidden="true">
                  <path d="M8 2v15M2 11l6 6 6-6" />
                </svg>
              </button>
            )}
          </section>
        ))}
        <ol className="map" aria-label="Stops">
          <span className="done" ref={done} />
          {stops.map((stop, i) => (
            <li key={stop.label} className={i === at ? 'here' : i < at ? 'past' : ''}>
              <button onClick={() => go(i)} aria-current={i === at ? 'step' : undefined}>
                {stop.label}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}
