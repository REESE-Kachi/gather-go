import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
export type EventRow = Tables["events"]["Row"];
export type FolderRow = Tables["folders"]["Row"];
export type FileRow = Tables["files"]["Row"];
export type ContactRow = Tables["contacts"]["Row"];
export type GroupRow = Tables["contact_groups"]["Row"];
export type MemberRow = Tables["contact_group_members"]["Row"];
export type ProfileRow = Tables["profiles"]["Row"];

export const FILE_BUCKET = "user-files";

/** Throws on a failed request so callers and React Query see one error path. */
export async function unwrap<T>(
  request: PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return data as T;
}

export const eventsQuery = queryOptions({
  queryKey: ["events"],
  queryFn: () => unwrap(supabase.from("events").select("*").order("starts_at")),
});

export const foldersQuery = queryOptions({
  queryKey: ["folders"],
  queryFn: () => unwrap(supabase.from("folders").select("*").order("name")),
});

export const filesQuery = queryOptions({
  queryKey: ["files"],
  queryFn: () => unwrap(supabase.from("files").select("*").order("name")),
});

export const contactsQuery = queryOptions({
  queryKey: ["contacts"],
  queryFn: () => unwrap(supabase.from("contacts").select("*").order("name")),
});

export const groupsQuery = queryOptions({
  queryKey: ["contact_groups"],
  queryFn: () => unwrap(supabase.from("contact_groups").select("*").order("name")),
});

export const membersQuery = queryOptions({
  queryKey: ["contact_group_members"],
  queryFn: () => unwrap(supabase.from("contact_group_members").select("*")),
});

export const profilesQuery = queryOptions({
  queryKey: ["profiles"],
  queryFn: () => unwrap(supabase.from("profiles").select("*")),
});

export function ownerNames(profiles: ProfileRow[]): Map<string, string> {
  return new Map(profiles.map((p) => [p.id, p.display_name || "Someone"]));
}

export type DayNoteRow = Tables["day_notes"]["Row"];

export const dayNotesQuery = (day: string) =>
  queryOptions({
    queryKey: ["day_notes", day],
    queryFn: () => unwrap(supabase.from("day_notes").select("*").eq("day", day).order("created_at")),
  });

/** Events that touch the given local day. */
export function eventsOnDay(events: EventRow[], day: Date): EventRow[] {
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const to = from + 24 * 60 * 60 * 1000 - 1;
  return events.filter(
    (e) => new Date(e.starts_at).getTime() <= to && new Date(e.ends_at).getTime() >= from,
  );
}
