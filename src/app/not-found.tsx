import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Page not found, Sai Deep K' };

export default function NotFound() {
  return (
    <main className="lost">
      <h2>Nothing stops here.</h2>
      <p>
        There’s no page at this address. <a href="/">Go back to the start</a>
      </p>
    </main>
  );
}
