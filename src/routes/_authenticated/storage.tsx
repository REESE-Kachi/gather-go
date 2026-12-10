import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  File as FileIcon,
  FileText,
  Film,
  ImageIcon,
  MoreVertical,
  Music,
  Star,
  Upload,
} from "lucide-react";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { toast } from "sonner";

import { PageHeader, PlusButton } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SharedMark } from "@/components/share-controls";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  FILE_BUCKET,
  filesQuery,
  foldersQuery,
  ownerNames,
  profilesQuery,
  unwrap,
  type FileRow,
  type FolderRow,
} from "@/lib/data";
import { pageHead } from "@/lib/head";
import { getSharedFileLink } from "@/lib/shared-files.functions";
import { canEdit, fileKind, formatBytes, sortFiles, type SortDir, type SortKey } from "@/lib/workspace";
import { cn } from "@/lib/utils";

type View = "mine" | "starred" | "shared";
const VIEWS: { value: View; label: string }[] = [
  { value: "mine", label: "My files" },
  { value: "starred", label: "Starred" },
  { value: "shared", label: "Shared with me" },
];
const SORTS: { value: SortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "date", label: "Date added" },
  { value: "size", label: "Size" },
  { value: "type", label: "Type" },
];
const MAX_BYTES = 50 * 1024 * 1024;

export const Route = createFileRoute("/_authenticated/storage")({
  validateSearch: (s: Record<string, unknown>): { view?: string; sort?: string; dir?: string } => {
    const pick = (key: string) => {
      const v = s[key];
      return typeof v === "string" && v ? v : undefined;
    };
    const view = pick("view");
    const sort = pick("sort");
    const dir = pick("dir");
    return { ...(view ? { view } : {}), ...(sort ? { sort } : {}), ...(dir ? { dir } : {}) };
  },
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(filesQuery),
      context.queryClient.ensureQueryData(foldersQuery),
      context.queryClient.ensureQueryData(profilesQuery),
    ]),
  head: () => pageHead("Storage", "Your files in folders. Upload, sort, star and share."),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: StoragePage,
});

type NameDialog =
  | { kind: "new-folder"; name: string }
  | { kind: "folder"; id: string; name: string }
  | { kind: "file"; id: string; name: string };

type Confirm = { title: string; text: string; run: () => Promise<void> };

function StoragePage() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: files } = useSuspenseQuery(filesQuery);
  const { data: folders } = useSuspenseQuery(foldersQuery);
  const { data: profiles } = useSuspenseQuery(profilesQuery);
  const names = ownerNames(profiles);

  const fileInput = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<string | null>(null);
  const [nameDialog, setNameDialog] = useState<NameDialog | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [dropOver, setDropOver] = useState<string | null>(null);
  const sharedLink = useServerFn(getSharedFileLink);

  const view: View = VIEWS.some((v) => v.value === search.view) ? (search.view as View) : "mine";
  const sort: SortKey = SORTS.some((s) => s.value === search.sort) ? (search.sort as SortKey) : "name";
  const dir: SortDir = search.dir === "desc" ? "desc" : "asc";

  const mine = files.filter((f) => canEdit(f, user.id));
  const sorted = (list: FileRow[]) => sortFiles(list, sort, dir);

  function setSearch(next: { view?: string; sort?: string; dir?: string }) {
    navigate({ to: ".", search: (prev) => ({ ...prev, ...next }), replace: true });
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: filesQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: foldersQuery.queryKey }),
    ]);
  }

  async function attempt(work: () => Promise<void>, failure: string, success?: string) {
    setBusy(true);
    try {
      await work();
      await refresh();
      if (success) toast.success(success);
    } catch (err) {
      console.error(err);
      toast.error(failure);
    } finally {
      setBusy(false);
    }
  }

  function pickFiles(folderId: string | null) {
    uploadTarget.current = folderId;
    fileInput.current?.click();
  }

  async function upload(list: File[], folderId: string | null) {
    if (list.length === 0) return;
    const tooBig = list.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) toast.error(`${tooBig[0]?.name ?? "A file"} is over 50 MB and was skipped.`);
    const ok = list.filter((f) => f.size <= MAX_BYTES);
    if (ok.length === 0) return;
    await attempt(
      async () => {
        for (const file of ok) {
          const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
          const path = `${user.id}/${crypto.randomUUID()}/${safe}`;
          const { error } = await supabase.storage.from(FILE_BUCKET).upload(path, file, {
            contentType: file.type || "application/octet-stream",
          });
          if (error) throw new Error(error.message);
          await unwrap(
            supabase
              .from("files")
              .insert({
                name: file.name,
                storage_path: path,
                size_bytes: file.size,
                mime_type: file.type,
                folder_id: folderId,
              })
              .select(),
          );
        }
      },
      "Couldn't upload. Please try again.",
      ok.length === 1 ? "File uploaded" : `${ok.length} files uploaded`,
    );
  }

  async function download(file: FileRow) {
    const url = await fileUrl(file, canEdit(file, user.id), sharedLink, true);
    if (!url) {
      toast.error("Couldn't download the file. Please try again.");
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const update = (file: FileRow, values: Partial<Pick<FileRow, "starred" | "shared" | "folder_id" | "name">>, done: string) =>
    attempt(
      async () => {
        await unwrap(supabase.from("files").update(values).eq("id", file.id).select());
      },
      "Couldn't save the change. Please try again.",
      done,
    );

  function askDeleteFile(file: FileRow) {
    setConfirm({
      title: `Delete "${file.name}"?`,
      text: "The file is removed for good.",
      run: () =>
        attempt(
          async () => {
            const { error } = await supabase.storage.from(FILE_BUCKET).remove([file.storage_path]);
            if (error) throw new Error(error.message);
            await unwrap(supabase.from("files").delete().eq("id", file.id).select());
          },
          "Couldn't delete the file. Please try again.",
          "File deleted",
        ),
    });
  }

  function askDeleteFolder(folder: FolderRow) {
    const inside = mine.filter((f) => f.folder_id === folder.id);
    setConfirm({
      title: `Delete the folder "${folder.name}"?`,
      text:
        inside.length === 0
          ? "The folder is empty."
          : `This also deletes the ${inside.length} file${inside.length === 1 ? "" : "s"} inside it, for good.`,
      run: () =>
        attempt(
          async () => {
            if (inside.length) {
              const { error } = await supabase.storage
                .from(FILE_BUCKET)
                .remove(inside.map((f) => f.storage_path));
              if (error) throw new Error(error.message);
            }
            await unwrap(supabase.from("folders").delete().eq("id", folder.id).select());
          },
          "Couldn't delete the folder. Please try again.",
          "Folder deleted",
        ),
    });
  }

  async function submitName(e: FormEvent) {
    e.preventDefault();
    if (!nameDialog) return;
    const name = nameDialog.name.trim();
    if (!name) {
      toast.error("Type a name.");
      return;
    }
    const current = nameDialog;
    await attempt(
      async () => {
        if (current.kind === "new-folder") await unwrap(supabase.from("folders").insert({ name }).select());
        else if (current.kind === "folder")
          await unwrap(supabase.from("folders").update({ name }).eq("id", current.id).select());
        else await unwrap(supabase.from("files").update({ name }).eq("id", current.id).select());
        setNameDialog(null);
      },
      "Couldn't save the name. Please try again.",
      current.kind === "new-folder" ? "Folder created" : "Renamed",
    );
  }

  function dropProps(key: string, folderId: string | null) {
    return {
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDropOver(key);
      },
      onDragLeave: () => setDropOver((cur) => (cur === key ? null : cur)),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setDropOver(null);
        void upload(Array.from(e.dataTransfer.files), folderId);
      },
    };
  }

  function grid(list: FileRow[], empty: string) {
    if (list.length === 0) return <p className="px-1 py-6 text-sm text-muted-foreground">{empty}</p>;
    return (
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {sorted(list).map((file) => {
          const own = canEdit(file, user.id);
          return (
            <li key={file.id} className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-soft">
              <div className="relative">
                <Thumbnail file={file} own={own} sharedLink={sharedLink} />
                {file.starred && own && (
                  <Star className="absolute top-2 left-2 size-4 fill-tag-amber text-tag-amber" aria-label="Starred" />
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="secondary"
                      size="icon"
                      className="absolute top-1.5 right-1.5 size-8"
                      aria-label={`Options for ${file.name}`}
                    >
                      <MoreVertical aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => void download(file)}>Download</DropdownMenuItem>
                    {own && (
                      <>
                        <DropdownMenuItem onSelect={() => setNameDialog({ kind: "file", id: file.id, name: file.name })}>
                          Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void update(file, { starred: !file.starred }, file.starred ? "Star removed" : "Starred")}
                        >
                          {file.starred ? "Remove star" : "Star"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() =>
                            void update(file, { shared: !file.shared }, file.shared ? "No longer shared" : "Shared with everyone")
                          }
                        >
                          {file.shared ? "Stop sharing" : "Share with everyone"}
                        </DropdownMenuItem>
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
                          <DropdownMenuSubContent>
                            <DropdownMenuItem
                              disabled={file.folder_id === null}
                              onSelect={() => void update(file, { folder_id: null }, "Moved")}
                            >
                              Unsorted
                            </DropdownMenuItem>
                            {folders.map((folder) => (
                              <DropdownMenuItem
                                key={folder.id}
                                disabled={file.folder_id === folder.id}
                                onSelect={() => void update(file, { folder_id: folder.id }, "Moved")}
                              >
                                {folder.name}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive" onSelect={() => askDeleteFile(file)}>
                          Delete
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="border-t px-3 py-2">
                <p className="truncate text-sm font-medium" title={file.name}>
                  {file.name}
                </p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate">
                    {formatBytes(file.size_bytes)}
                    {!own && ` · ${names.get(file.user_id) ?? "Someone"}`}
                  </span>
                  {own && file.shared && <SharedMark />}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  const sectionBar = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border bg-card px-3 py-1.5";

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Storage"
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <PlusButton label="Add" disabled={busy} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => pickFiles(null)}>Upload files</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setNameDialog({ kind: "new-folder", name: "" })}>
                New folder
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        className="hidden"
        aria-label="Choose files to upload"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          void upload(list, uploadTarget.current);
        }}
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Which files to show" className="flex rounded-lg border bg-card p-1">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              type="button"
              role="tab"
              aria-selected={view === v.value}
              onClick={() => setSearch({ view: v.value })}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                view === v.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="sort-by" className="text-sm text-muted-foreground">
            Sort by
          </Label>
          <Select value={sort} onValueChange={(value) => setSearch({ sort: value })}>
            <SelectTrigger id="sort-by" className="w-36 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            aria-label={dir === "asc" ? "Ascending order, switch to descending" : "Descending order, switch to ascending"}
            onClick={() => setSearch({ dir: dir === "asc" ? "desc" : "asc" })}
          >
            {dir === "asc" ? <ArrowDownAZ aria-hidden="true" /> : <ArrowUpAZ aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {view === "starred" && (
        <div className="mt-6">{grid(mine.filter((f) => f.starred), "Nothing starred yet. Star a file from its options.")}</div>
      )}
      {view === "shared" && (
        <div className="mt-6">
          {grid(files.filter((f) => !canEdit(f, user.id)), "Nobody has shared a file with you yet.")}
        </div>
      )}
      {view === "mine" && (
        <div className="mt-6 flex flex-col gap-8">
          {folders.map((folder) => (
            <section
              key={folder.id}
              aria-label={folder.name}
              {...dropProps(folder.id, folder.id)}
              className={cn("rounded-2xl p-1 transition-colors", dropOver === folder.id && "bg-accent")}
            >
              <div className={sectionBar}>
                <h2 className="truncate font-display text-xl">{folder.name}</h2>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Upload to ${folder.name}`}
                    onClick={() => pickFiles(folder.id)}
                  >
                    <Upload aria-hidden="true" />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={`Options for folder ${folder.name}`}>
                        <MoreVertical aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setNameDialog({ kind: "folder", id: folder.id, name: folder.name })}>
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onSelect={() => askDeleteFolder(folder)}>
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <div className="mt-3">
                {grid(mine.filter((f) => f.folder_id === folder.id), "Empty. Drop files here or use the upload button.")}
              </div>
            </section>
          ))}

          <section
            aria-label="Unsorted"
            {...dropProps("unsorted", null)}
            className={cn("rounded-2xl p-1 transition-colors", dropOver === "unsorted" && "bg-accent")}
          >
            <div className={sectionBar}>
              <h2 className="truncate font-display text-xl">Unsorted</h2>
              <Button variant="ghost" size="icon" className="size-8" aria-label="Upload to Unsorted" onClick={() => pickFiles(null)}>
                <Upload aria-hidden="true" />
              </Button>
            </div>
            <div className="mt-3">
              {grid(
                mine.filter((f) => f.folder_id === null),
                mine.length === 0
                  ? "No files yet. Drop files here or use the plus button to upload."
                  : "Files outside a folder show up here.",
              )}
            </div>
          </section>
        </div>
      )}

      <Dialog open={nameDialog !== null} onOpenChange={(open) => !open && setNameDialog(null)}>
        <DialogContent className="sm:max-w-md">
          {nameDialog && (
            <form onSubmit={submitName} className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle className="font-display text-2xl font-normal">
                  {nameDialog.kind === "new-folder" ? "New folder" : "Rename"}
                </DialogTitle>
                <DialogDescription>
                  {nameDialog.kind === "new-folder" ? "Folders group your files into sections." : "Choose a new name."}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-1.5">
                <Label htmlFor="item-name">Name</Label>
                <Input
                  id="item-name"
                  value={nameDialog.name}
                  onChange={(e) => setNameDialog({ ...nameDialog, name: e.target.value })}
                  maxLength={120}
                  autoFocus
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setNameDialog(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {nameDialog.kind === "new-folder" ? "Create folder" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const run = confirm?.run;
                setConfirm(null);
                if (run) void run();
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type SharedLink = (args: { data: { fileId: string; download: boolean } }) => Promise<{ path: string | null }>;

/** Owners read their files straight from storage; everyone else gets a link the server checks first. */
async function fileUrl(file: FileRow, own: boolean, sharedLink: SharedLink, download: boolean): Promise<string | null> {
  if (own) {
    const { data, error } = await supabase.storage
      .from(FILE_BUCKET)
      .createSignedUrl(file.storage_path, download ? 60 : 3600, download ? { download: file.name } : {});
    return error || !data ? null : data.signedUrl;
  }
  const { path } = await sharedLink({ data: { fileId: file.id, download } });
  return path ? `${import.meta.env['VITE_SUPABASE_URL']}${path}` : null;
}

function Thumbnail({ file, own, sharedLink }: { file: FileRow; own: boolean; sharedLink: SharedLink }) {
  const isImage = file.mime_type.startsWith("image/");
  const { data: url } = useQuery({
    queryKey: ["thumbnail", file.id, own],
    enabled: isImage,
    staleTime: own ? 50 * 60 * 1000 : 4 * 60 * 1000,
    queryFn: () => fileUrl(file, own, sharedLink, false),
  });

  const Icon = isImage
    ? ImageIcon
    : file.mime_type.startsWith("video/")
      ? Film
      : file.mime_type.startsWith("audio/")
        ? Music
        : file.mime_type.startsWith("text/") || file.mime_type === "application/pdf"
          ? FileText
          : FileIcon;

  return (
    <div className="flex aspect-[4/3] items-center justify-center bg-muted">
      {isImage && url ? (
        <img src={url} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
          <Icon className="size-9" aria-hidden="true" />
          <span className="text-[11px] font-semibold tracking-wide uppercase">{fileKind(file)}</span>
        </div>
      )}
    </div>
  );
}
