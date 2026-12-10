import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";

import { AppShell } from "@/components/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { profilesQuery } from "@/lib/data";

// Client-only gate: the session lives in the browser, so the server cannot check it.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    const authUser = data.user;
    if (!authUser) throw redirect({ to: "/auth" });
    const meta = authUser.user_metadata as Record<string, unknown>;
    const email = authUser.email ?? "";
    const metaName = meta["full_name"] ?? meta["name"];
    const name =
      typeof metaName === "string" && metaName.trim() ? metaName.trim() : (email.split("@")[0] ?? "You");
    return { user: { id: authUser.id, email, name } };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  // Keep the display name others see on shared items up to date.
  useEffect(() => {
    supabase
      .from("profiles")
      .upsert({ id: user.id, display_name: user.name })
      .then(({ error }) => {
        if (!error) queryClient.invalidateQueries({ queryKey: profilesQuery.queryKey });
      });
  }, [user.id, user.name, queryClient]);

  return (
    <AppShell user={user}>
      <Outlet />
    </AppShell>
  );
}
