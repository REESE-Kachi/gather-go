import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { format, isValid, parse } from "date-fns";
import { MapPin, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PageHeader, PlusButton } from "@/components/app-shell";
import { draftForDay, draftFromEvent, EventDialog, type Draft } from "@/components/event-dialog";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { ShareSwitch, SharedMark } from "@/components/share-controls";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { dayNotesQuery, eventsOnDay, eventsQuery, ownerNames, profilesQuery, unwrap } from "@/lib/data";
import { pageHead } from "@/lib/head";
import { canEdit, initials, TAG_CHIP, tagColor } from "@/lib/workspace";
import { cn } from "@/lib/utils";

function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = parse(value, "yyyy-MM-dd", new Date());
  return isValid(date) ? date : null;
}

export const Route = createFileRoute("/_authenticated/day/$date")({
  loader: ({ context, params }) => {
    if (!parseDay(params.date)) throw notFound();
    return Promise.all([
      context.queryClient.ensureQueryData(eventsQuery),
      context.queryClient.ensureQueryData(profilesQuery),
      context.queryClient.ensureQueryData(dayNotesQuery(params.date)),
    ]);
  },
  head: ({ params }) => pageHead(`Day ${params.date}`, "Events and notes for one day."),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: DayPage,
});

function DayPage() {
  const { user } = Route.useRouteContext();
  const { date } = Route.useParams();
  const queryClient = useQueryClient();
  const { data: events } = useSuspenseQuery(eventsQuery);
  const { data: profiles } = useSuspenseQuery(profilesQuery);
  const { data: notes } = useSuspenseQuery(dayNotesQuery(date));
  const names = ownerNames(profiles);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [body, setBody] = useState("");
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);

  const day = parseDay(date) ?? new Date();
  const dayEvents = eventsOnDay(events, day).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      toast.error("Write something first.");
      return;
    }
    setSaving(true);
    try {
      await unwrap(supabase.from("day_notes").insert({ day: date, body: body.trim(), shared }).select());
      await queryClient.invalidateQueries({ queryKey: dayNotesQuery(date).queryKey });
      setBody("");
      setShared(false);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't save the note. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote(id: string) {
    try {
      await unwrap(supabase.from("day_notes").delete().eq("id", id).select());
      await queryClient.invalidateQueries({ queryKey: dayNotesQuery(date).queryKey });
    } catch (err) {
      console.error(err);
      toast.error("Couldn't delete the note. Please try again.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={format(day, "do MMMM yyyy")}
        leading={
          <Button asChild variant="outline" size="icon" className="size-11 [&_svg]:size-6">
            <Link to="/calendar" search={{ month: format(day, "yyyy-MM") }} aria-label="Back to calendar">
              <X aria-hidden="true" />
            </Link>
          </Button>
        }
        action={<PlusButton label="New event" onClick={() => setDraft(draftForDay(day))} />}
      />

      <section aria-labelledby="day-events" className="mt-8">
        <h2 id="day-events" className="font-display text-2xl">
          Events
        </h2>
        {dayEvents.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed bg-card/60 px-6 py-8 text-center text-sm text-muted-foreground">
            Nothing planned on this day.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {dayEvents.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => setDraft(draftFromEvent(event))}
                  className={cn(
                    "block w-full rounded-xl border-l-4 px-4 py-3 text-left transition hover:brightness-95",
                    TAG_CHIP[tagColor(event.color)],
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{event.title}</span>
                    {canEdit(event, user.id) ? (
                      event.shared && <SharedMark />
                    ) : (
                      <SharedMark label={`From ${names.get(event.user_id) ?? "someone"}`} />
                    )}
                  </span>
                  <span className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                    <span>
                      {event.all_day
                        ? "All day"
                        : `${format(new Date(event.starts_at), "h:mmaaa")} – ${format(new Date(event.ends_at), "h:mmaaa")}`}
                    </span>
                    {event.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {event.location}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="day-notes" className="mt-10">
        <h2 id="day-notes" className="font-display text-2xl">
          Notes
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {notes.map((note) => (
            <li key={note.id} className="rounded-xl border bg-card p-4 shadow-soft">
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
                  {initials(names.get(note.user_id) ?? "?")}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {canEdit(note, user.id) ? "You" : (names.get(note.user_id) ?? "Someone")}
                </span>
                {note.shared && <SharedMark />}
                {canEdit(note, user.id) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label="Delete note"
                    onClick={() => deleteNote(note.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{note.body}</p>
            </li>
          ))}
        </ul>

        <form onSubmit={addNote} className="mt-4 flex flex-col gap-3">
          <Textarea
            aria-label="New note"
            placeholder="Write a note for this day…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            maxLength={2000}
            className="bg-card"
          />
          <ShareSwitch id="note-shared" checked={shared} onChange={setShared} />
          <Button type="submit" size="lg" disabled={saving} className="h-12 text-base">
            Add note
          </Button>
        </form>
      </section>

      <EventDialog draft={draft} setDraft={setDraft} userId={user.id} names={names} />
    </div>
  );
}
