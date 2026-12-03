<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Server functions forward to the external UniApê Express API when the UNIAPE_API_URL secret is set (src/lib/api-proxy.ts); without it they run locally, so the app works with or without the separate backend.

- Derive tenancy labels from active housing relationships rather than introducing privilege roles on profiles; classification is presentation, not an admin grant.
- Keep housing lifecycle and review eligibility enforced in PostgreSQL triggers/RPCs; server-only termination RPCs receive the authenticated caller ID after participant authorization to prevent spoofing and concurrent updates.
- Use calendar-month review cycles, per-pair cycle uniqueness, reciprocal blind disclosure and database-assigned review weights; client submissions cannot choose disclosure or weight.
- Keep Express-compatible upgrade sources under backend-update and mirror changed server functions there; the external deployment is independent of this repository.
- Property photo uploads use a private owner-scoped Storage bucket with signed display links; enforce the five-photo cap both in validation and PostgreSQL.
- Transport uses the OSM pedestrian routing endpoint and shared pure validation helpers; never interpret driving durations or street centroids as exact walking results.
