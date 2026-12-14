# FreightLine: Feature Summary

Advanced Front-End final project, **Option 3: Project Management Board**, with a freight theme. Setup, demo accounts, and a test script are in the [README](README.md).

How the Option 3 words map to this app: **Project** = Contract, **Task** = Load, **Assignee** = Driver, **Status** = Posted / Bidding / Booked / In Transit / Delivered, **Due date** = delivery deadline, **Users** = Shipper and Dispatcher.

## Required features completed

### Part 1: Required technologies

| Technology | Where it is used |
|---|---|
| React + TypeScript | Typed function components and hooks. Shared types in `client/src/lib/types.ts` use string unions for status, priority, and role, so a wrong value does not compile. |
| Tailwind CSS | All styling. Built mobile first: the board's columns scroll sideways on a phone, forms stack to one column, the sidebar becomes a slide-over menu. Light and dark themes come from one set of color tokens in `index.css`. Status colors are the same on every page and on the map. |
| React Router | 6 pages plus a 404 (Overview, Contract, Load Board, Fleet, Log in, Sign up), a `ProtectedRoute` that remembers where you were going, a `RoleGuard` for dispatcher-only pages, a 404 page. Pages load on demand. |
| TanStack Query | `useQuery` for contracts, loads, bids, drivers, documents, the dashboard numbers, and the map's road routes. `useMutation` for every create, edit, delete, bid, accept, assign, start, and upload. Mutations refetch the data on screen, on success and on failure. |
| State management | `useState` for forms and menus, URL search params for filters, the board/map view, and the open load, Context for the signed-in user, the theme, and toasts. |
| Forms and validation | Controlled inputs checked with Zod (required fields, positive amounts, deadline after pickup, email format, file type and size). Errors show under each field. The server validates again and its field errors show in the same place. |
| WebSockets | SignalR (runs on WebSockets). One connection while signed in, closed on logout and unmount, with a "Reconnecting" notice and catch-up on reconnect. It is optional for this option, but it is what makes the two-account board live. |

### Part 2: Option 3 features

| Feature | Status |
|---|---|
| Create, edit, delete projects (contracts) | Done. Cards show name, customer, load count, and a progress bar. Delete asks first and is blocked while a load is In Transit. |
| Projects show information and progress | Done. Stats and completion % on every card and on the board. |
| Navigate between projects | Done. Every contract is listed in the sidebar and as a card on the Overview. |
| Create, edit, delete tasks (loads) | Done. Title, description, commodity, origin, destination, pickup, deadline, weight, rate, priority. Edit until Booked. Delete asks first. |
| Task fields: title, description, status, priority, due date, assignee | Done (assignee is the driver). |
| Board organized by status | Done. Five columns with counts. The same loads can also be shown on a map. |
| Move tasks between statuses | Done through each card's **Move to** menu, which only offers the legal next status and says what is missing when it is locked. The server enforces the same rule. |
| Filter by at least two properties | Done. Status, priority, driver, and city/title search, all saved in the URL. |
| Log in and log out, protected routes | Done. Identity + cookie session, restored on reload. |
| Two accounts on a shared project | Done. The shipper adds a dispatcher by email. Both see the same board, and changes show up on the other screen without a refresh. |
| Users cannot reach projects they are not on | Done and tested. The server returns 403 and no data, even when the API is called directly. The UI shows "No access". |
| Changes by one user visible to the other | Done, live over SignalR. |
| Dashboard: total, completed, in progress, overdue, completion % | Done on the Overview (all contracts) and on every contract. Calculated from the stored loads, never hardcoded. |

### Part 3: Backend and persistence

- ASP.NET Core 8 Web API, Entity Framework Core 8, SQLite, with migrations applied at startup.
- Everything persists: users, contracts, memberships, drivers, loads, bids, document records, and uploaded files.
- Failed requests show a message with a **Retry** button (checked with the network off). Forms keep what was typed.
- No hardcoded data in the frontend. Demo data comes from a seed class on the server.

### Part 4: Authentication and routing

- ASP.NET Core Identity: sign up, log in, log out, lockout after repeated failures.
- Not a frontend boolean: every API endpoint requires a signed-in user, and every endpoint checks role and contract membership in one place (`AccessService`).
- Signed-out API calls get 401 (not a redirect). Signed-out pages redirect to `/login` and return you afterward.
- Profiles are identified by the Identity user id inside an `HttpOnly`, `SameSite=Lax` cookie. Passwords are hashed by Identity.

### Part 5: UI/UX

- A sidebar with the pages, the contracts, and an account menu (theme and Log out). A load opens in a panel beside the page instead of on a page of its own, so there is nothing to go back from. A toast on every save or failure.
- Light and dark mode, following the system setting until you pick one.
- Live maps on the Overview, each contract, the Load Board, the Fleet page, and every load.
- Loading placeholders, empty states with a next step, error states with Retry, confirmation before every delete.
- Checked on a wide desktop window and at 390px wide, in both themes.
- Accessible basics: labeled fields, `aria-invalid` and `role="alert"` on errors, dialogs that trap focus and close on Escape, a visible focus ring.

### Part 6: Code quality

- Domain rules in domain classes (`Load.AcceptBid`, `AssignDriver`, `StartTrip`, and so on), one exception handler, one access check.
- 37 automated server tests (business rules and the API's permission checks).
- The frontend is split into `lib`, `hooks`, `context`, `realtime`, `components`, and `pages`. Small single-purpose components, query keys in one place, validation schemas in one place.
- The SignalR connection is cleaned up on logout and unmount. The TypeScript build is strict with no `any`. No secrets in the repository.

## Business rules and where they are enforced

| Rule | Enforced by |
|---|---|
| A load moves forward through its statuses | `Load.MoveTo` / `NextStatus`; the Move to menu is built from the same method |
| Many bids, only one accepted | `Load.AcceptBid` and a unique database index (`IX_Bids_OneAcceptedPerLoad`) |
| Only a contract's shipper posts or accepts; only its dispatchers bid, assign, or start | `AccessService` on every endpoint |
| A driver is on one trip at a time | `Driver.BeginTrip` and a unique database index on In Transit loads |
| A trip needs a driver | `Load.StartTrip` |
| Completion % = delivered / total | `StatsCalculator` |
| A dispatcher must be added to a contract to see its loads | Membership check in every load query |
| A dispatcher sees only their own bids | `Mapper.VisibleBids`; accepted amounts are hidden from other dispatchers |
| Only the winner assigns a driver or starts the trip, with their own drivers | `Load.AssignDriver` / `StartTrip` |
| Two people acting at once | A version number on each load turns the second save into a 409 |

## Testing done

| What | Result |
|---|---|
| `dotnet test server.Tests` | 37 tests pass |
| `npm run build` (strict type check, then build) | Clean |
| Scripted API run against a fresh database (permissions, validation, bidding, accept, driver rules, trip delivery, documents, sign-up) | All checks pass |
| Scripted browser run with three signed-in users (shipper and two dispatchers) | Passed: deadline validation, live bid appearing on the other screen without refresh, accept, driver picker, Start Trip, progress bar rising on both screens, delivery by the background service, filters in the URL and surviving a refresh, document upload and the 5 MB rejection, offline error with Retry, logout, mobile layout |

The scripted browser run above was done before the interface was redesigned on 2026-12-14. After the redesign the pages were checked by hand in Chrome (Overview, a contract's board and map, the load panel, Load Board, Fleet, the Team dialog, log in) in light and dark, on a wide window and at 390px, and the production build was loaded once. The flows that change data (post, bid, accept, assign, start trip, upload) were not run again after the redesign. Their logic was not changed, only how they look and where they sit.

Not covered by a repeatable automated test: the frontend itself (there is no Vitest or Playwright suite in the repository), and two people racing on the same load at the same instant.

## Incomplete features and known issues

- **Places come from a built-in list of 69** hubs. There is no free-text address or geocoding, so a load can only run between those cities.
- **Trips are simulated, in real time.** A trip's length is its road distance at an average truck speed (or the minutes the dispatcher types when starting it), drive time only. On the map the truck moves along the road route by that percentage. It is a timer, not GPS, and the "near Ephraim" label is still estimated along the straight line between the two towns.
- **Maps need the internet.** Basemap tiles come from OpenFreeMap and road lines from the public OSRM demo router (both free, no key). Offline, the basemap is blank and routes fall back to straight lines. The rest of the app is unaffected.
- **No drag and drop** for moving cards. Status changes go through the Move to menu, by design, so the rules can explain themselves.
- **No task comments, no email verification, no password reset.** Dispatchers are added only by an existing account's email.
- **Removing a driver** who has delivered loads clears the driver's name on those old loads.
- **The Move to menu only starts trips by itself.** Bidding, Booked, and Delivered happen through bids and arrival, so those menu entries are shown locked with the reason.
- **Cookie security.** The cookie is `SameSite=Lax` and `HttpOnly`, but there are no anti-forgery tokens and it is not marked `Secure` (the app runs on plain http on localhost). Serving it over https would need `Secure` turned on.
- **One server instance.** SQLite and the in-process trip timer assume a single server.
- **Time zones.** Times are stored in UTC and shown in the browser's local time.
- **Two accounts in one browser** share a login cookie. Use two browsers or an incognito window for the two-account demo.

## Bonus features (for the up-to-10 bonus points)

These go beyond the required Option 3 list. Grading is the instructor's call.

1. **Load Board and bidding.** Dispatchers search open loads and place one bid per load (a new bid replaces the old one). The shipper compares bids lowest first and accepts one. The others become Rejected. Bid privacy is enforced on the server.
2. **Real-time collaboration.** A change by one account (new load, bid, accept, driver assigned, trip started, delivered) appears on the other account's screen without a refresh, through SignalR, with reconnect handling.
3. **Live truck tracking on a real map.** Vector maps (MapLibre GL) with each load's road route and a truck moving along it, plus percent, miles left, ETA countdown, the town it is near, and its average speed, all calculated from the trip's start time so every screen agrees. Dispatchers set the drive time when they start a trip, and the demo data includes short local gravel hauls in Sanpete County, Utah (Manti to Ephraim is a 10-minute drive). A server-side background service finishes trips and frees drivers even when nobody has the page open.
4. **Documents.** PDF, PNG, or JPG files up to 5 MB per load, labeled Rate Confirmation, Bill of Lading, or Proof of Delivery. The server checks size, extension, and the file's actual bytes, stores files under random names, and checks permission on every download.
5. **Fleet management.** Dispatchers add, edit, and remove drivers and trucks and see who is free.
