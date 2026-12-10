import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { useState } from "react";

import { PageHeader, PlusButton } from "@/components/app-shell";
import { draftForDay, draftFromEvent, EventDialog, type Draft } from "@/components/event-dialog";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SharedMark } from "@/components/share-controls";
import { eventsOnDay, eventsQuery, ownerNames, profilesQuery } from "@/lib/data";
import { pageHead } from "@/lib/head";
import { TAG_DOT, tagColor } from "@/lib/workspace";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/home")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(eventsQuery),
      context.queryClient.ensureQueryData(profilesQuery),
    ]),
  head: () => pageHead("Home", "What's on today."),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: HomePage,
});

function HomePage() {
  const { user } = Route.useRouteContext();
  const { data: events } = useSuspenseQuery(eventsQuery);
  const { data: profiles } = useSuspenseQuery(profilesQuery);
  const [draft, setDraft] = useState<Draft | null>(null);

  const today = new Date();
  const todays = eventsOnDay(events, today).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Home"
        action={<PlusButton label="New event" onClick={() => setDraft(draftForDay(today))} />}
      />

      <section aria-labelledby="daily-heading" className="mt-8">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="daily-heading" className="font-display text-2xl">
            Daily
          </h2>
          <Link
            to="/day/$date"
            params={{ date: format(today, "yyyy-MM-dd") }}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {format(today, "EEEE, MMMM d")}
          </Link>
        </div>

        {todays.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed bg-card/60 px-6 py-14 text-center">
            <p className="font-display text-2xl">Nothing planned today</p>
            <p className="mt-1 text-sm text-muted-foreground">Use the plus button to add something.</p>
          </div>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-2xl border bg-card shadow-soft">
            {todays.map((event) => (
              <li key={event.id} className="border-b last:border-b-0">
                <button
                  type="button"
                  onClick={() => setDraft(draftFromEvent(event))}
                  className="grid w-full grid-cols-[5.5rem_minmax(0,1fr)] items-center text-left transition-colors hover:bg-accent/50"
                >
                  <span className="border-r px-4 py-3 text-sm font-medium text-muted-foreground tabular-nums">
                    {event.all_day ? "All day" : format(new Date(event.starts_at), "h:mmaaa")}
                  </span>
                  <span className="flex min-w-0 items-center gap-2.5 px-4 py-3">
                    <span className={cn("size-2.5 shrink-0 rounded-full", TAG_DOT[tagColor(event.color)])} aria-hidden="true" />
                    <span className="truncate font-medium">{event.title}</span>
                    {event.shared && <SharedMark />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <EventDialog draft={draft} setDraft={setDraft} userId={user.id} names={ownerNames(profiles)} />
    </div>
  );
}
