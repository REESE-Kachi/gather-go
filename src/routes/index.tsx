import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CalendarDays, FolderOpen, Users } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { APP_NAME } from "@/lib/head";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${APP_NAME} — calendar, files and contacts in one place` },
      {
        name: "description",
        content:
          "Keep your calendar, files and contacts together. Everything is private by default, and you choose what to share.",
      },
      { property: "og:title", content: `${APP_NAME} — calendar, files and contacts in one place` },
      {
        property: "og:description",
        content: "Private by default. Share an event, a file or a group of contacts when you want to.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  {
    icon: CalendarDays,
    title: "Calendar",
    text: "Click any day to add an event. Open it again to change the time, place or notes.",
  },
  {
    icon: FolderOpen,
    title: "Files",
    text: "Upload into folders, star what matters, and sort by name, size, type or date.",
  },
  {
    icon: Users,
    title: "Contacts",
    text: "Keep people in groups — a team, a client, a family — and find them in a second.",
  },
];

function Index() {
  const navigate = useNavigate();

  // Signed-in visitors (including the return from sign-in) go straight to their workspace.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/home", replace: true });
    });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <p className="font-display text-2xl tracking-tight">{APP_NAME}</p>
        <Button asChild variant="outline">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-24">
        <section className="pt-14 pb-16 md:pt-24">
          <p className="text-sm font-medium tracking-wide text-primary uppercase">One place for the week</p>
          <h1 className="mt-4 max-w-3xl font-display text-5xl leading-[1.05] tracking-tight text-balance md:text-7xl">
            Your dates, your documents, your people.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Everything you add is private to you. Flip one switch on an event, a file or a group to
            share it with everyone else who signs in.
          </p>
          <Button asChild size="lg" className="mt-8">
            <Link to="/auth">Get started</Link>
          </Button>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="rounded-2xl border bg-card p-6 shadow-soft">
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <f.icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-5 font-display text-2xl">{f.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
