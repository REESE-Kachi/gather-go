import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Search, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PageHeader, PlusButton } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { ShareSwitch, SharedMark } from "@/components/share-controls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  contactsQuery,
  groupsQuery,
  membersQuery,
  ownerNames,
  profilesQuery,
  unwrap,
  type ContactRow,
} from "@/lib/data";
import { pageHead } from "@/lib/head";
import { canEdit, initials, TAG_COLORS, TAG_DOT, tagColor, type TagColor } from "@/lib/workspace";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/groups")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => {
    const q = s["q"];
    return typeof q === "string" && q ? { q } : {};
  },
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(contactsQuery),
      context.queryClient.ensureQueryData(groupsQuery),
      context.queryClient.ensureQueryData(membersQuery),
      context.queryClient.ensureQueryData(profilesQuery),
    ]),
  head: () => pageHead("Groups", "Your contacts, organized into groups you can share."),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: GroupsPage,
});

type ContactDraft = {
  id: string | null;
  ownerId: string | null;
  name: string;
  email: string;
  phone: string;
  company: string;
  role: string;
  notes: string;
  shared: boolean;
  groupIds: string[];
};

type GroupDraft = {
  id: string | null;
  name: string;
  color: TagColor;
  shared: boolean;
};

function GroupsPage() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: contacts } = useSuspenseQuery(contactsQuery);
  const { data: groups } = useSuspenseQuery(groupsQuery);
  const { data: members } = useSuspenseQuery(membersQuery);
  const { data: profiles } = useSuspenseQuery(profilesQuery);
  const names = ownerNames(profiles);

  const [contactDraft, setContactDraft] = useState<ContactDraft | null>(null);
  const [groupDraft, setGroupDraft] = useState<GroupDraft | null>(null);
  const [saving, setSaving] = useState(false);

  const myGroups = groups.filter((g) => canEdit(g, user.id));
  const q = (search.q ?? "").trim().toLowerCase();
  const matches = (c: ContactRow) =>
    !q || [c.name, c.email, c.company, c.role, c.phone].some((v) => v.toLowerCase().includes(q));
  const visible = contacts.filter(matches);
  const inGroup = (groupId: string) =>
    visible.filter((c) => members.some((m) => m.group_id === groupId && m.contact_id === c.id));
  const groupIds = new Set(groups.map((g) => g.id));
  const ungrouped = visible.filter(
    (c) => !members.some((m) => m.contact_id === c.id && groupIds.has(m.group_id)),
  );

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: contactsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: membersQuery.queryKey }),
    ]);
  }

  function openContact(contact: ContactRow | null, groupId?: string) {
    if (!contact) {
      setContactDraft({
        id: null,
        ownerId: null,
        name: "",
        email: "",
        phone: "",
        company: "",
        role: "",
        notes: "",
        shared: false,
        groupIds: groupId ? [groupId] : [],
      });
      return;
    }
    setContactDraft({
      id: contact.id,
      ownerId: contact.user_id,
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      company: contact.company,
      role: contact.role,
      notes: contact.notes,
      shared: contact.shared,
      groupIds: members.filter((m) => m.contact_id === contact.id).map((m) => m.group_id),
    });
  }

  const contactReadOnly =
    contactDraft?.ownerId != null && !canEdit({ user_id: contactDraft.ownerId }, user.id);

  async function saveContact(e: FormEvent) {
    e.preventDefault();
    if (!contactDraft || contactReadOnly) return;
    if (!contactDraft.name.trim()) {
      toast.error("Add a name.");
      return;
    }
    const values = {
      name: contactDraft.name.trim(),
      email: contactDraft.email.trim(),
      phone: contactDraft.phone.trim(),
      company: contactDraft.company.trim(),
      role: contactDraft.role.trim(),
      notes: contactDraft.notes.trim(),
      shared: contactDraft.shared,
    };
    setSaving(true);
    try {
      let contactId = contactDraft.id;
      if (contactId) {
        await unwrap(supabase.from("contacts").update(values).eq("id", contactId).select());
      } else {
        const rows = await unwrap(supabase.from("contacts").insert(values).select());
        contactId = rows[0]?.id ?? null;
      }
      if (contactId) {
        const mine = new Set(myGroups.map((g) => g.id));
        const before = members
          .filter((m) => m.contact_id === contactId && mine.has(m.group_id))
          .map((m) => m.group_id);
        const after = contactDraft.groupIds.filter((id) => mine.has(id));
        const removed = before.filter((id) => !after.includes(id));
        const added = after.filter((id) => !before.includes(id));
        if (removed.length) {
          await unwrap(
            supabase
              .from("contact_group_members")
              .delete()
              .eq("contact_id", contactId)
              .in("group_id", removed)
              .select(),
          );
        }
        if (added.length) {
          const id = contactId;
          await unwrap(
            supabase
              .from("contact_group_members")
              .insert(added.map((group_id) => ({ contact_id: id, group_id })))
              .select(),
          );
        }
      }
      await refresh();
      toast.success(contactDraft.id ? "Contact updated" : "Contact added");
      setContactDraft(null);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't save the contact. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteContact() {
    if (!contactDraft?.id || contactReadOnly) return;
    setSaving(true);
    try {
      await unwrap(supabase.from("contacts").delete().eq("id", contactDraft.id).select());
      await refresh();
      toast.success("Contact deleted");
      setContactDraft(null);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't delete the contact. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function saveGroup(e: FormEvent) {
    e.preventDefault();
    if (!groupDraft) return;
    if (!groupDraft.name.trim()) {
      toast.error("Name the group.");
      return;
    }
    const values = { name: groupDraft.name.trim(), color: groupDraft.color, shared: groupDraft.shared };
    setSaving(true);
    try {
      if (groupDraft.id) await unwrap(supabase.from("contact_groups").update(values).eq("id", groupDraft.id).select());
      else await unwrap(supabase.from("contact_groups").insert(values).select());
      await refresh();
      toast.success(groupDraft.id ? "Group updated" : "Group created");
      setGroupDraft(null);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't save the group. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteGroup() {
    if (!groupDraft?.id) return;
    setSaving(true);
    try {
      await unwrap(supabase.from("contact_groups").delete().eq("id", groupDraft.id).select());
      await refresh();
      toast.success("Group deleted. Its contacts were kept.");
      setGroupDraft(null);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't delete the group. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function contactList(list: ContactRow[], empty: string) {
    if (list.length === 0) return <p className="px-2 py-3 text-sm text-muted-foreground">{empty}</p>;
    return (
      <ul className="flex flex-col">
        {list.map((contact) => {
          const mine = canEdit(contact, user.id);
          const sub = [contact.role, contact.company].filter(Boolean).join(" · ") || contact.email || contact.phone;
          return (
            <li key={contact.id}>
              <button
                type="button"
                onClick={() => openContact(contact)}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-accent/60"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border bg-card text-sm font-semibold">
                  {initials(contact.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{contact.name}</span>
                  {sub && <span className="block truncate text-sm text-muted-foreground">{sub}</span>}
                </span>
                {mine ? (
                  contact.shared && <SharedMark />
                ) : (
                  <SharedMark label={`From ${names.get(contact.user_id) ?? "someone"}`} />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Groups"
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <PlusButton label="Add" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openContact(null)}>New contact</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setGroupDraft({ id: null, name: "", color: "teal", shared: false })}>
                New group
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          aria-label="Search contacts"
          placeholder="Search by name, company, email…"
          className="bg-card pl-9"
          value={search.q ?? ""}
          onChange={(e) =>
            navigate({ to: ".", search: e.target.value ? { q: e.target.value } : {}, replace: true })
          }
        />
      </div>

      {groups.length === 0 && contacts.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed bg-card/60 px-6 py-14 text-center">
          <p className="font-display text-2xl">No groups or contacts yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Use the plus button to create a group, then add people to it.</p>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-8">
        {groups.map((group) => {
          const mine = canEdit(group, user.id);
          return (
            <section key={group.id} aria-label={group.name}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border bg-card px-3 py-1.5">
                <h2 className="flex min-w-0 items-center gap-2.5">
                  <span className={cn("size-2.5 shrink-0 rounded-full", TAG_DOT[tagColor(group.color)])} aria-hidden="true" />
                  <span className="truncate font-display text-xl">{group.name}</span>
                  {mine ? group.shared && <SharedMark /> : <SharedMark label={`From ${names.get(group.user_id) ?? "someone"}`} />}
                </h2>
                {mine && (
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Add contact to ${group.name}`}
                      onClick={() => openContact(null, group.id)}
                    >
                      <UserPlus aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Edit group ${group.name}`}
                      onClick={() =>
                        setGroupDraft({ id: group.id, name: group.name, color: tagColor(group.color), shared: group.shared })
                      }
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
              <div className="mt-1">{contactList(inGroup(group.id), q ? "No one matches." : "No one in this group yet.")}</div>
            </section>
          );
        })}

        {ungrouped.length > 0 && (
          <section aria-label="Not in a group">
            <div className="rounded-lg border bg-card px-3 py-2">
              <h2 className="font-display text-xl">Not in a group</h2>
            </div>
            <div className="mt-1">{contactList(ungrouped, "")}</div>
          </section>
        )}
      </div>

      <Dialog open={contactDraft !== null} onOpenChange={(open) => !open && setContactDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {contactDraft && (
            <form onSubmit={saveContact} className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle className="font-display text-2xl font-normal">
                  {contactReadOnly ? "Shared contact" : contactDraft.id ? "Edit contact" : "New contact"}
                </DialogTitle>
                <DialogDescription>
                  {contactReadOnly
                    ? `Shared by ${names.get(contactDraft.ownerId ?? "") ?? "someone"}. Only they can change it.`
                    : "Only a name is required."}
                </DialogDescription>
              </DialogHeader>
              <fieldset disabled={contactReadOnly} className="flex flex-col gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="contact-name">Name</Label>
                  <Input
                    id="contact-name"
                    value={contactDraft.name}
                    onChange={(e) => setContactDraft({ ...contactDraft, name: e.target.value })}
                    maxLength={120}
                    autoFocus
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="contact-email">Email</Label>
                    <Input
                      id="contact-email"
                      type="email"
                      value={contactDraft.email}
                      onChange={(e) => setContactDraft({ ...contactDraft, email: e.target.value })}
                      maxLength={200}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="contact-phone">Phone</Label>
                    <Input
                      id="contact-phone"
                      type="tel"
                      value={contactDraft.phone}
                      onChange={(e) => setContactDraft({ ...contactDraft, phone: e.target.value })}
                      maxLength={40}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="contact-company">Company</Label>
                    <Input
                      id="contact-company"
                      value={contactDraft.company}
                      onChange={(e) => setContactDraft({ ...contactDraft, company: e.target.value })}
                      maxLength={120}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="contact-role">Role</Label>
                    <Input
                      id="contact-role"
                      value={contactDraft.role}
                      onChange={(e) => setContactDraft({ ...contactDraft, role: e.target.value })}
                      maxLength={120}
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="contact-notes">Notes</Label>
                  <Textarea
                    id="contact-notes"
                    value={contactDraft.notes}
                    onChange={(e) => setContactDraft({ ...contactDraft, notes: e.target.value })}
                    rows={3}
                    maxLength={2000}
                  />
                </div>
                {!contactReadOnly && myGroups.length > 0 && (
                  <div className="grid gap-2">
                    <span className="text-sm font-medium">Groups</span>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {myGroups.map((group) => (
                        <div key={group.id} className="flex items-center gap-2">
                          <Checkbox
                            id={`contact-group-${group.id}`}
                            checked={contactDraft.groupIds.includes(group.id)}
                            onCheckedChange={(checked) =>
                              setContactDraft({
                                ...contactDraft,
                                groupIds:
                                  checked === true
                                    ? [...contactDraft.groupIds, group.id]
                                    : contactDraft.groupIds.filter((id) => id !== group.id),
                              })
                            }
                          />
                          <Label htmlFor={`contact-group-${group.id}`} className="font-normal">
                            {group.name}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {!contactReadOnly && (
                  <ShareSwitch
                    id="contact-shared"
                    checked={contactDraft.shared}
                    onChange={(shared) => setContactDraft({ ...contactDraft, shared })}
                  />
                )}
              </fieldset>
              <DialogFooter className="gap-2 sm:justify-between">
                {contactDraft.id && !contactReadOnly ? (
                  <Button type="button" variant="ghost" className="text-destructive" disabled={saving} onClick={deleteContact}>
                    Delete
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setContactDraft(null)}>
                    {contactReadOnly ? "Close" : "Cancel"}
                  </Button>
                  {!contactReadOnly && (
                    <Button type="submit" disabled={saving}>
                      {contactDraft.id ? "Save changes" : "Add contact"}
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={groupDraft !== null} onOpenChange={(open) => !open && setGroupDraft(null)}>
        <DialogContent className="sm:max-w-md">
          {groupDraft && (
            <form onSubmit={saveGroup} className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle className="font-display text-2xl font-normal">
                  {groupDraft.id ? "Edit group" : "New group"}
                </DialogTitle>
                <DialogDescription>Groups help you organize contacts, like a team or a client.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-1.5">
                <Label htmlFor="group-name">Group name</Label>
                <Input
                  id="group-name"
                  value={groupDraft.name}
                  onChange={(e) => setGroupDraft({ ...groupDraft, name: e.target.value })}
                  maxLength={80}
                  autoFocus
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
                      aria-checked={groupDraft.color === color}
                      aria-label={color}
                      onClick={() => setGroupDraft({ ...groupDraft, color })}
                      className={cn(
                        "size-7 rounded-full ring-offset-2 ring-offset-background transition-shadow",
                        TAG_DOT[color],
                        groupDraft.color === color && "ring-2 ring-foreground",
                      )}
                    />
                  ))}
                </div>
              </div>
              <ShareSwitch
                id="group-shared"
                checked={groupDraft.shared}
                onChange={(shared) => setGroupDraft({ ...groupDraft, shared })}
                hint="Others who sign in can see this group and the contacts in it."
              />
              <DialogFooter className="gap-2 sm:justify-between">
                {groupDraft.id ? (
                  <Button type="button" variant="ghost" className="text-destructive" disabled={saving} onClick={deleteGroup}>
                    Delete group
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setGroupDraft(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {groupDraft.id ? "Save changes" : "Create group"}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
