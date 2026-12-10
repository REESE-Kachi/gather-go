import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isBefore,
  isToday,
  parse,
  startOfDay,
  startOfMonth,
} from "date-fns";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";

import { PageHeader, PlusButton } from "@/components/app-shell";
import { draftForDay, draftFromEvent, EventDialog, type Draft } from "@/components/event-dialog";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { eventsOnDay, eventsQuery, ownerNames, profilesQuery, type EventRow } from "@/lib/data";
import { pageHead } from "@/lib/head";
import { TAG_CHIP, tagColor } from "@/lib/workspace";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/calendar")({
  validateSearch: (s: Record<string, unknown>): { month?: string } => {
    const m = s["month"];
    return typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? { month: m } : {};
  },
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(eventsQuery),
      context.queryClient.ensureQueryData(profilesQuery),
    ]),
  head: () => pageHead("Calendar", "Your months at a glance. Add, change and share events."),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CalendarPage,
});

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_SHOWN = 3;

function CalendarPage() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: events } = useSuspenseQuery(eventsQuery);
  const { data: profiles } = useSuspenseQuery(profilesQuery);
  const [draft, setDraft] = useState<Draft | null>(null);

  const first = search.month
    ? parse(`${search.month}-01`, "yyyy-MM-dd", new Date())
    : startOfMonth(new Date());
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => addMonths(first, i));

  function goTo(date: Date | null) {
    navigate({ to: ".", search: date ? { month: format(date, "yyyy-MM") } : {} });
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Calendar"
        action={<PlusButton label="New event" onClick={() => setDraft(draftForDay(new Date()))} />}
      />

      <div className="mt-5 flex items-center justify-center gap-2">
        <Button variant="outline" size="sm" onClick={() => goTo(addMonths(first, -1))}>
          <ChevronUp aria-hidden="true" />
          Earlier
        </Button>
        <Button variant="outline" size="sm" onClick={() => goTo(null)}>
          Today
        </Button>
        <Button variant="outline" size="sm" onClick={() => goTo(addMonths(first, 1))}>
          Later
          <ChevronDown aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-5 flex flex-col gap-8">
        {months.map((month) => (
          <MonthGrid
            key={month.toISOString()}
            month={month}
            events={events}
            onEvent={(event) => setDraft(draftFromEvent(event))}
          />
        ))}
      </div>

      <EventDialog draft={draft} setDraft={setDraft} userId={user.id} names={ownerNames(profiles)} />
    </div>
  );
}

function MonthGrid({
  month,
  events,
  onEvent,
}: {
  month: Date;
  events: EventRow[];
  onEvent: (event: EventRow) => void;
}) {
  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const blanks = getDay(startOfMonth(month));
  const today = startOfDay(new Date());

  return (
    <section aria-label={format(month, "MMMM yyyy")}>
      <h2 className="rounded-lg border bg-card px-4 py-2 font-display text-xl">{format(month, "MMMM yyyy")}</h2>
      <div className="mt-2 overflow-hidden rounded-2xl border bg-card shadow-soft">
        <div className="grid grid-cols-7 border-b bg-muted/60 text-center text-[11px] font-medium text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <div key={d} className="truncate px-1 py-1.5">
              <span className="md:hidden">{d.slice(0, 3)}</span>
              <span className="hidden md:inline">{d}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: blanks }, (_, i) => (
            <div key={`blank-${i}`} className="border-r border-b bg-muted/30" />
          ))}
          {days.map((day) => {
            const dayEvents = eventsOnDay(events, day);
            const past = isBefore(day, today);
            return (
              <div
                key={day.toISOString()}
                className={cn(
                  "relative min-h-20 border-r border-b p-1.5 md:min-h-28",
                  past && "bg-tag-coral/8",
                  isToday(day) && "bg-accent",
                )}
              >
                <Link
                  to="/day/$date"
                  params={{ date: format(day, "yyyy-MM-dd") }}
                  aria-label={`Open ${format(day, "MMMM d, yyyy")}`}
                  className="absolute inset-0 transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-hidden"
                />
                <span
                  className={cn(
                    "pointer-events-none relative flex size-6 items-center justify-center rounded-full text-xs font-medium",
                    past && "text-muted-foreground",
                    isToday(day) && "bg-primary text-primary-foreground",
                  )}
                >
                  {format(day, "d")}
                </span>
                <ul className="pointer-events-none relative mt-1 flex flex-col gap-1">
                  {dayEvents.slice(0, 3).map((event) => (
                    <li key={event.id}>
                      <button
                        type="button"
                        onClick={() => onEvent(event)}
                        className={cn(
                          "pointer-events-auto block w-full truncate rounded-md border-l-2 px-1.5 py-0.5 text-left text-xs font-medium hover:brightness-95",
                          TAG_CHIP[tagColor(event.color)],
                        )}
                      >
                        {event.title}
                      </button>
                    </li>
                  ))}
                  {dayEvents.length > 3 && (
                    <li className="px-1.5 text-[11px] text-muted-foreground">+{dayEvents.length - 3} more</li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
