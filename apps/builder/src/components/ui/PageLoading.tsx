/**
 * Placeholder while a page's first data arrives. Hidden for the first 200 ms,
 * so fast loads never flash it. `data-loading` tells the page timer the page
 * isn't on screen yet.
 */
export default function PageLoading() {
  return (
    <div data-loading role="status" aria-label="Loading" className="page-loading space-y-3.5">
      <div className="h-24 rounded-xl border border-border bg-surface" />
      <div className="h-72 rounded-xl border border-border bg-surface" />
    </div>
  );
}
