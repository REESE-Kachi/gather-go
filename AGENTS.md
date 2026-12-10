<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Data access: signed-in screens under `src/routes/_authenticated/` read and write through the browser Supabase client with RLS; query options live in `src/lib/data.ts`. Exception: files shared by someone else are read through `getSharedFileLink` (`src/lib/shared-files.functions.ts`), because storage rules allow owners only. Why: RLS scopes every table; storage must stay owner-bound.
- Sharing: every shareable table has `user_id` and a `shared` flag; SELECT policies allow owner OR shared, writes are owner-only, and the UI gates edits with `canEdit` from `src/lib/workspace.ts`. Why: one rule for all item types.
- Every signed-in screen starts with `PageHeader` (menu button, centered title, one plus action) from `src/components/app-shell.tsx`. Why: matches the user's wireframe.
- Event create/edit goes through `EventDialog` in `src/components/event-dialog.tsx`. Why: home, calendar and day pages share it.
- Filters, sort and search text live in route search params, not component state.
- Theme: one dark token set in `:root` of `src/styles.css`, no `.dark` block and no theme switch. Why: the user forbids a light mode.
