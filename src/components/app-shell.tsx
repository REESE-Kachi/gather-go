import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarDays, FolderOpen, Home, LogOut, Menu, Plus, Users } from "lucide-react";
import { createContext, forwardRef, useContext, useState, type ComponentProps, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { APP_NAME } from "@/lib/head";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/workspace";

const NAV = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/calendar", label: "Plans", icon: CalendarDays },
  { to: "/storage", label: "Storage", icon: FolderOpen },
  { to: "/groups", label: "Groups", icon: Users },
] as const;

const ShellContext = createContext<{ toggleSidebar: () => void }>({ toggleSidebar: () => {} });

/** The bar at the top of every screen: menu button, centered title, one action on the right. */
export function PageHeader({
  title,
  leading,
  action,
}: {
  title: string;
  leading?: ReactNode;
  action?: ReactNode;
}) {
  const { toggleSidebar } = useContext(ShellContext);
  return (
    <header className="sticky top-0 z-30 -mx-4 grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-2 border-b bg-background/90 px-4 py-3 backdrop-blur-sm md:-mx-8 md:px-8">
      <div className="flex">
        {leading ?? (
          <Button
            variant="ghost"
            size="icon"
            className="hidden size-11 md:inline-flex [&_svg]:size-6"
            aria-label="Show or hide the menu"
            onClick={toggleSidebar}
          >
            <Menu aria-hidden="true" />
          </Button>
        )}
      </div>
      <h1 className="truncate text-center font-display text-3xl tracking-[0.08em] uppercase md:text-4xl">
        {title}
      </h1>
      <div className="flex justify-end">{action}</div>
    </header>
  );
}

export const PlusButton = forwardRef<HTMLButtonElement, ComponentProps<typeof Button> & { label: string }>(
  function PlusButton({ label, className, ...props }, ref) {
    return (
      <Button ref={ref} size="icon" aria-label={label} className={cn("size-11 [&_svg]:size-6", className)} {...props}>
        <Plus aria-hidden="true" />
      </Button>
    );
  },
);

export function AppShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <ShellContext.Provider value={{ toggleSidebar: () => setSidebarOpen((open) => !open) }}>
    <div
      className={cn(
        "min-h-screen bg-background md:grid",
        sidebarOpen ? "md:grid-cols-[15rem_minmax(0,1fr)]" : "md:grid-cols-[minmax(0,1fr)]",
      )}
    >
      <aside
        className={cn(
          "hidden border-r bg-sidebar md:sticky md:top-0 md:h-screen md:flex-col",
          sidebarOpen && "md:flex",
        )}
      >
        <div className="px-5 pt-6 pb-4">
          <p className="font-display text-2xl leading-none tracking-tight">{APP_NAME}</p>
          <p className="mt-1 text-xs text-muted-foreground">Calendar, files and people</p>
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 px-3">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent"
              activeProps={{ className: "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary" }}
            >
              <item.icon className="size-4" aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t p-3">
          <div className="flex items-center gap-3 px-2 py-1.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="mt-1 w-full justify-start" onClick={handleSignOut}>
            <LogOut aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </aside>

      <header className="flex items-center justify-between border-b bg-sidebar px-4 py-3 md:hidden">
        <p className="font-display text-xl tracking-tight">{APP_NAME}</p>
        <Button variant="ghost" size="sm" onClick={handleSignOut}>
          <LogOut aria-hidden="true" />
          Sign out
        </Button>
      </header>

      <main className="min-w-0 px-4 pb-24 md:px-8 md:pb-10">{children}</main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-sidebar md:hidden"
      >
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex flex-col items-center gap-1 py-2.5 text-xs font-medium text-muted-foreground"
            activeProps={{ className: "text-primary" }}
          >
            <item.icon className="size-5" aria-hidden="true" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
    </ShellContext.Provider>
  );
}
