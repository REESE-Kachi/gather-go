import { useQueryClient } from "@tanstack/react-query";
import { addHours, format, setHours, startOfDay } from "date-fns";
import { MapPin } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ShareSwitch, SharedMark } from "@/components/share-controls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { eventsQuery, unwrap, type EventRow } from "@/lib/data";
import { canEdit, TAG_COLORS, TAG_DOT, tagColor, type TagColor } from "@/lib/workspace";
import { cn } from "@/lib/utils";

const INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";

export type Draft = {
  id: string | null;
  ownerId: string | null;
  title: string;
  description: string;
  location: string;
  start: string;
  end: string;
  allDay: boolean;
  color: TagColor;
  shared: boolean;
};

export function draftForDay(day: Date): Draft {
  const start = setHours(startOfDay(day), 9);
  return {
    id: null,
    ownerId: null,
    title: "",
    description: "",
    location: "",
    start: format(start, INPUT_FORMAT),
    end: format(addHours(start, 1), INPUT_FORMAT),
    allDay: false,
    color: "teal",
    shared: false,
  };
}

export function draftFromEvent(event: EventRow): Draft {
  return {
    id: event.id,
    ownerId: event.user_id,
    title: event.title,
    description: event.description,
    location: event.location,
    start: format(new Date(event.starts_at), INPUT_FORMAT),
    end: format(new Date(event.ends_at), INPUT_FORMAT),
    allDay: event.all_day,
    color: tagColor(event.color),
    shared: event.shared,
  };
}

export function EventDialog({
  draft,
  setDraft,
  userId,
  names,
}: {
  draft: Draft | null;
  setDraft: (draft: Draft | null) => void;
  userId: string;
  names: Map<string, string>;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  const readOnly = draft?.ownerId != null && !canEdit({ user_id: draft.ownerId }, userId);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!draft || readOnly) return;
    const start = new Date(draft.start);
    const end = new Date(draft.end);
    if (!draft.title.trim()) {
      toast.error("Give the event a title.");
      return;
    }
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      toast.error("Pick a start and an end.");
      return;
    }
    if (end < start) {
      toast.error("The end can't be before the start.");
      return;
    }
    const values = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      location: draft.location.trim(),
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      all_day: draft.allDay,
      color: draft.color,
      shared: draft.shared,
    };
    setSaving(true);
    try {
      if (draft.id) await unwrap(supabase.from("events").update(values).eq("id", draft.id).select());
      else await unwrap(supabase.from("events").insert(values).select());
      await queryClient.invalidateQueries({ queryKey: eventsQuery.queryKey });
      toast.success(draft.id ? "Event updated" : "Event added");
      setDraft(null);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't save the event. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!draft?.id || readOnly) return;
    setSaving(true);
    try {
      await unwrap(supabase.from("events").delete().eq("id", draft.id).select());
      await queryClient.invalidateQueries({ queryKey: eventsQuery.queryKey });
      toast.success("Event deleted");
      setDraft(null);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't delete the event. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {draft && (
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle className="font-display text-2xl font-normal">
                  {readOnly ? "Shared event" : draft.id ? "Edit event" : "New event"}
                </DialogTitle>
                <DialogDescription>
                  {readOnly
                    ? `Shared by ${names.get(draft.ownerId ?? "") ?? "someone"}. Only they can change it.`
                    : "Set the details, then save."}
                </DialogDescription>
              </DialogHeader>

              <fieldset disabled={readOnly} className="flex flex-col gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="event-title">Title</Label>
                  <Input
                    id="event-title"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="Team lunch"
                    maxLength={120}
                    autoFocus
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="event-start">Starts</Label>
                    <Input
                      id="event-start"
                      type="datetime-local"
                      value={draft.start}
                      onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="event-end">Ends</Label>
                    <Input
                      id="event-end"
                      type="datetime-local"
                      value={draft.end}
                      onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="event-all-day"
                    checked={draft.allDay}
                    onCheckedChange={(allDay) => setDraft({ ...draft, allDay })}
                  />
                  <Label htmlFor="event-all-day">All day</Label>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="event-location">
                    <MapPin className="mr-1 inline size-3.5" aria-hidden="true" />
                    Place
                  </Label>
                  <Input
                    id="event-location"
                    value={draft.location}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                    maxLength={200}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="event-notes">Notes</Label>
                  <Textarea
                    id="event-notes"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    rows={3}
                    maxLength={2000}
                  />
                </div>
                <div className="grid gap-1.5">
                  <span className="text-sm font-medium">Color</span>
                  <div role="radiogroup" aria-label="Color" className="flex gap-2">
                    {TAG_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        role="radio"
                        aria-checked={draft.color === color}
                        aria-label={color}
                        onClick={() => setDraft({ ...draft, color })}
                        className={cn(
                          "size-7 rounded-full ring-offset-2 ring-offset-background transition-shadow",
                          TAG_DOT[color],
                          draft.color === color && "ring-2 ring-foreground",
                        )}
                      />
                    ))}
                  </div>
                </div>
                {!readOnly && (
                  <ShareSwitch
                    id="event-shared"
                    checked={draft.shared}
                    onChange={(shared) => setDraft({ ...draft, shared })}
                  />
                )}
              </fieldset>

              <DialogFooter className="gap-2 sm:justify-between">
                {draft.id && !readOnly ? (
                  <Button type="button" variant="ghost" className="text-destructive" disabled={saving} onClick={handleDelete}>
                    Delete
                  </Button>
                ) : (
                  <span>{readOnly && <SharedMark />}</span>
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                    {readOnly ? "Close" : "Cancel"}
                  </Button>
                  {!readOnly && (
                    <Button type="submit" disabled={saving}>
                      {draft.id ? "Save changes" : "Add event"}
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
  );
}
