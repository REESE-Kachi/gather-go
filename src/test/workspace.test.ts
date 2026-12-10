import { describe, expect, it } from "vitest";

import { canEdit, sortFiles } from "@/lib/workspace";

describe("sharing", () => {
  it("lets only the owner change an item, even when it is shared", () => {
    const item = { user_id: "owner", shared: true };
    expect(canEdit(item, "owner")).toBe(true);
    expect(canEdit(item, "someone-else")).toBe(false);
  });
});

describe("file sorting", () => {
  const files = [
    { name: "b.pdf", size_bytes: 300, created_at: "2026-01-02T00:00:00Z", mime_type: "application/pdf" },
    { name: "a.txt", size_bytes: 900, created_at: "2026-01-01T00:00:00Z", mime_type: "text/plain" },
    { name: "c.jpg", size_bytes: 100, created_at: "2026-01-03T00:00:00Z", mime_type: "image/jpeg" },
  ];
  const names = (key: Parameters<typeof sortFiles>[1], dir: Parameters<typeof sortFiles>[2]) =>
    sortFiles(files, key, dir).map((f) => f.name);

  it("sorts by name, size, date and type in both directions", () => {
    expect(names("name", "asc")).toEqual(["a.txt", "b.pdf", "c.jpg"]);
    expect(names("size", "desc")).toEqual(["a.txt", "b.pdf", "c.jpg"]);
    expect(names("size", "asc")).toEqual(["c.jpg", "b.pdf", "a.txt"]);
    expect(names("date", "desc")).toEqual(["c.jpg", "b.pdf", "a.txt"]);
    expect(names("type", "asc")).toEqual(["c.jpg", "b.pdf", "a.txt"]);
  });
});
