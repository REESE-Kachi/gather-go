// Pure rules shared by the calendar, files and contacts screens.

export type Owned = { user_id: string };

/** Only the owner of an item may change or delete it; shared items are read-only for others. */
export function canEdit(item: Owned, userId: string): boolean {
  return item.user_id === userId;
}

export type SortKey = "name" | "size" | "date" | "type";
export type SortDir = "asc" | "desc";

export type SortableFile = {
  name: string;
  size_bytes: number;
  created_at: string;
  mime_type: string;
};

export function fileKind(file: { name: string; mime_type: string }): string {
  const dot = file.name.lastIndexOf(".");
  if (dot > 0 && dot < file.name.length - 1) return file.name.slice(dot + 1).toLowerCase();
  return file.mime_type.split("/")[1] ?? "file";
}

export function sortFiles<T extends SortableFile>(files: T[], key: SortKey, dir: SortDir): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...files].sort((a, b) => {
    let diff = 0;
    if (key === "size") diff = a.size_bytes - b.size_bytes;
    else if (key === "date") diff = a.created_at.localeCompare(b.created_at);
    else if (key === "type") diff = fileKind(a).localeCompare(fileKind(b));
    if (diff === 0) diff = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    return diff * sign;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[i] ?? "KB"}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export const TAG_COLORS = ["teal", "coral", "amber", "violet", "slate"] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export function tagColor(value: string): TagColor {
  return (TAG_COLORS as readonly string[]).includes(value) ? (value as TagColor) : "teal";
}

export const TAG_DOT: Record<TagColor, string> = {
  teal: "bg-tag-teal",
  coral: "bg-tag-coral",
  amber: "bg-tag-amber",
  violet: "bg-tag-violet",
  slate: "bg-tag-slate",
};

export const TAG_CHIP: Record<TagColor, string> = {
  teal: "bg-tag-teal/15 border-tag-teal",
  coral: "bg-tag-coral/15 border-tag-coral",
  amber: "bg-tag-amber/20 border-tag-amber",
  violet: "bg-tag-violet/15 border-tag-violet",
  slate: "bg-tag-slate/15 border-tag-slate",
};
