"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-5 py-20 text-center">
      <h1>This page did not load</h1>
      <p className="mt-2 text-soft">Check your internet, then try again. Nothing you ordered is lost.</p>
      <button className="btn-main mt-6" onClick={reset}>Try again</button>
    </main>
  );
}
