/**
 * The small heading of an inbox section ("Schedule", "Booking") with its count in a grey circle.
 * count null = not known yet (still loading): no circle.
 */
export function SectionHeading({ id, title, count }: { id: string; title: string; count: number | null }) {
  return (
    <h3 id={id} className="flex items-center gap-2 text-sm font-semibold">
      {title}
      {count !== null && (
        <span
          aria-label={`${count} new`}
          className="rounded-full bg-zinc-200 px-2 text-xs font-medium leading-5 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200"
        >
          {count}
        </span>
      )}
    </h3>
  );
}
