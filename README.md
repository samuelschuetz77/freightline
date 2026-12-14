# FreightLine

FreightLine is a freight-line management app built as the Advanced Front-End final project (Option 3: Project Management Board, with a freight theme).

A **shipper** posts loads inside **contracts**. **Dispatchers** (trucking companies) bid on those loads. The shipper accepts one bid, and the winning dispatcher assigns a **driver** and starts the trip. The truck then moves along its road route on a live map until the load is delivered. Every load moves through five stages on a board: Posted, Bidding, Booked, In Transit, Delivered.

This is a class demo. It does not arrange, insure, or pay for any real shipment. The only fake part is the truck, which moves on a timer.

- Feature list, known issues, and bonus features: [FEATURE_SUMMARY.md](FEATURE_SUMMARY.md)
- The proposal this was built from (pages, workflows, acceptance tests, data plan): [docs/PROPOSAL.md](docs/PROPOSAL.md)

## Technologies

| Part | Technology |
|---|---|
| Frontend | React 19 + TypeScript, Vite |
| Styling | Tailwind CSS 4 (mobile first), light and dark themes from one set of color tokens |
| Maps | MapLibre GL with OpenFreeMap vector basemaps, road routes from the public OSRM demo router |
| Routing | React Router 7: protected routes and a role guard |
| Server data | TanStack Query 5: `useQuery` to load, `useMutation` to change |
| Forms | Controlled inputs validated with Zod, errors shown under each field |
| Shared state | React state, plus Context for the signed-in user, the theme, and toasts |
| Backend | ASP.NET Core 8 Web API, Entity Framework Core 8 (migrations) |
| Database | SQLite (one file, nothing to install) |
| Login | ASP.NET Core Identity with a cookie session |
| Live updates | SignalR (runs on WebSockets) |

## What you need

- **.NET 8 SDK or newer.** The project targets `net8.0` (the LTS release). A newer SDK such as 9 or 10 builds it fine, but the **.NET 8 runtime** must be installed to run it. Check with `dotnet --list-runtimes`.
- **Node.js 20 or newer** (built and tested on Node 24).

No database server, API keys, or accounts are needed. The app itself runs on localhost. The maps need an internet connection: the basemap tiles come from OpenFreeMap and the road lines from the public OSRM demo router, both free and keyless. Offline, everything else still works, the basemap is blank, and routes are drawn as straight lines.

## Run it

Open two terminals.

**1. The backend**

```bash
cd server
dotnet run
```

It listens on **http://localhost:5080**. On first start it creates the SQLite file `server/freightline.db` by applying the EF Core migrations, then loads demo data. (If `dotnet run` picks a different environment or URL, use `dotnet run --launch-profile http`.)

**2. The frontend**

```bash
cd client
npm install
npm run dev
```

Open **http://localhost:5173**. The Vite dev server forwards `/api` and `/hubs` (the live connection) to the backend, so the browser only talks to one address and the login cookie works for both.

### Reset the demo data

Stop the server, delete `server/freightline.db*` and the `server/uploads/` folder, then start it again. The seeded numbers below are for a fresh database. Trips run in real time, so the seeded gravel trucks arrive within minutes and the long-haul trucks within hours. Reset whenever you want a fresh set of trucks on the road.

### Change the backend port

The backend port is set in `server/Properties/launchSettings.json`. If you change it, start the client with `VITE_API_TARGET=http://localhost:<port> npm run dev`.

## Demo accounts

These accounts are created by the seed data on first start. The passwords are demo-only, and nothing real is protected by them. The login page also has buttons that fill them in.

| Account | Email | Password | What it is for |
|---|---|---|---|
| Shipper | `shipper@freightline.demo` | `Shipper123!` | Owns all three contracts. Posts loads, accepts bids, adds dispatchers. |
| Dispatcher | `dispatcher@freightline.demo` | `Dispatcher123!` | On all three contracts. Has 7 drivers, including dump trucks. |
| Second dispatcher | `dispatcher2@freightline.demo` | `Dispatcher123!` | On the Acme contract only. A rival bidder with 2 drivers. |
| Outsider | `outsider@freightline.demo` | `Outsider123!` | On no contract. Used to prove "No access". |
| Quick test | username `test` | `password` | A dispatcher on all three contracts, with one end-dump driver. The login box accepts an email or a username. |

You can also sign up for a new shipper or dispatcher account on the Sign up page.

> **Two accounts at once:** a browser has one login cookie per site, so logging in as the dispatcher in a second tab logs the shipper out. For the two-account demo use **two different browsers**, or one normal window plus one **incognito/private window**.

The seed data gives you three contracts:

- **Acme Foods: Denver to Salt Lake** has 7 loads in every status, including one overdue, one load with two competing bids, and one booked load waiting for a driver.
- **Harbor Retail: Seattle to Boise** has exactly 4 loads: 1 Delivered, 1 In Transit, 1 overdue Posted, 1 Posted. Its numbers are Total 4, Completed 1, In progress 1, Overdue 1, Completion 25%.
- **Sanpete County Gravel: Manti Pit Hauling** has 9 short local gravel hauls out of Manti, Utah. Three trucks are on the road right now at different points on their routes (Manti to Ephraim is about 8 miles, a 10-minute drive). Two loads are Booked with a driver already assigned, ready for you to click **Start Trip**. The rest are open for bids or delivered.

## Finding your way around

- **Sidebar.** Overview, plus Load Board and Fleet for dispatchers, then every contract you are on. The account button at the bottom switches between light, dark, and "match system", and logs out. On a phone the sidebar is behind the menu button.
- **Overview.** A live map of every truck on the road, the numbers across all your contracts, and the contract cards. Shippers create, edit, and delete contracts here.
- **A contract.** Its numbers, then its loads as a five-column **Board** or on the **Map** (the switch is next to the filters).
- **A load.** Click any load, on a board, in a list, or on a map, and it opens in a panel on the right without leaving the page. The panel has the route map, live tracking, details, driver, bids, and documents. The URL gains `?load=<id>`, so an open load can be linked, and Back closes it.

## How to test the main features

Use the numbers from the proposal's acceptance tests. Use two browsers (or incognito) for the shipper and a dispatcher.

1. **Sign-in protection (test 1).** While signed out, open `http://localhost:5173/contracts/1`. You land on the login page. After logging in you are sent back to that contract.
2. **No access (test 2).** Log in as the **outsider** and open the Acme contract's URL (for example `/contracts/1`). You see "No access", and the Overview and the sidebar list no contracts.
3. **Post a load (tests 3 and 4).** As the shipper, open Acme and click **Post Load**. Set the deadline before the pickup and save: the error shows under the deadline field and nothing is saved. Fix it and save: the card appears in Posted. Refresh, or log out and back in: it is still there.
4. **Live bidding (tests 5 and 6).** Dispatcher in the other browser: open **Load Board**, click your new load (in the list or on the map), and enter an amount in the bid form in the panel that opens. Without refreshing, the shipper's board moves the load to Bidding. Bid as the second dispatcher too. The shipper clicks the load's card, sees the bids lowest first in the panel, and clicks **Accept**. The load is Booked, one bid is Accepted and the other Rejected. (A dispatcher only ever sees their own bid.)
5. **Assign and start (tests 7, 10, 11).** As the winning dispatcher, click the booked load, pick a free driver in the panel (drivers already on a trip are disabled), and click **Start Trip**. Start Trip asks for an **estimated drive time**. It starts at an estimate from the distance, and you can type any number of minutes (type 10 for a ten-minute delivery). For a quick demo, open **Pea gravel for Ephraim school playground** in the Sanpete contract: a driver is already assigned, so it is one click. Both screens show the truck moving along the road on the map, with "near Ephraim", miles left, and a countdown. When the bar hits 100% the load flips to Delivered by itself and the driver is free again. In the shipper's **Move to** menu on a Posted card, Delivered is never available.
6. **Dashboard stats (test 8).** The Overview shows the numbers across every contract. Open the **Harbor Retail** contract from the sidebar: Total 4, Completed 1, In progress 1, Overdue 1, Completion 25%.
7. **Filters (test 9).** On a contract set Status to Booked and Priority to Hot. Only loads matching both show, and both appear in the URL. Refresh to keep them.
8. **Documents (test 12).** Click a load and, at the bottom of its panel, upload a small PDF as a Bill of Lading. It appears with a download link. A file over 5 MB or of the wrong type is rejected with a message before anything is uploaded.
9. **Failed request (test 13).** With the backend stopped (or the network offline), reload a contract. You see an error with a **Retry** button, not a blank page. Start the backend again and click Retry.
10. **Shared project.** As the shipper, open a contract, click **Team**, and add a dispatcher by email. They see the contract's loads on their Load Board.

### Automated tests

```bash
dotnet test server.Tests      # 37 tests: the business rules and the API's permission checks
cd client && npm run build    # type-checks the whole frontend, then builds it
```

## How it is organized

```
FreightLine/
  server/                 ASP.NET Core API
    Domain/               The business rules (Load, Bid, Driver, Contract) and statistics
    Data/                 EF Core DbContext, migrations, demo seed data
    Api/                  Controllers, response shapes, error handling
    Services/             Access checks, SignalR notifier, document storage, trip timer
    Hubs/                 The SignalR hub
  server.Tests/           xUnit tests for the rules and the API
  client/
    src/lib/              API functions, types, Zod schemas, formatting
    src/hooks/            TanStack Query hooks (queries and mutations)
    src/context/          Auth, theme, and toast Context
    src/realtime/         The SignalR connection
    src/components/       Reusable components (LoadCard, BidPanel, DriverPicker, ...)
    src/pages/            One file per route (Overview, Contract, Load Board, Fleet, Log in, Sign up)
```

### Where the rules live

The rules from the proposal are methods on the domain classes: `Load.PlaceBid`, `AcceptBid`, `AssignDriver`, `StartTrip`, `FinishTrip`, and `MoveTo`. Each one refuses an illegal move by throwing a `DomainException`, and one exception handler turns that into a 400, 403, 404, or 409. A controller can call a rule but cannot skip it.

- A load can only move forward one stage, and only the next stage is offered in the **Move to** menu.
- Only one bid per load can be Accepted. A unique database index enforces it, not just the code.
- A driver can only be on one trip at a time. This is enforced twice: the driver record and a unique database index.
- If two people change the same load at the same moment, a version number makes the second save fail with a clear message (409) instead of overwriting the first.

### Login and permissions

- Sign up, log in, and log out use ASP.NET Core Identity. The session is an `HttpOnly`, `SameSite=Lax` cookie, and the frontend restores it on reload by calling `/api/auth/me`.
- Every endpoint requires a signed-in user unless it is marked anonymous (login and sign-up only). A signed-out API call gets `401`, not a redirect.
- Every endpoint goes through one `AccessService` that checks the role and the contract membership. A user who is not on a contract gets `403` and no data, even if they call the API directly.
- The shipper adds a dispatcher by email. The server does the lookup and only for the contract's shipper, so nobody can browse other users' emails.
- A dispatcher sees only their own bids and only the accepted amounts of loads they won. The shipper sees every bid on their loads.
- Passwords are hashed by Identity. There are no secrets in the repository: the only credentials are the demo-only accounts above.
- `.gitignore` covers `bin/`, `obj/`, `node_modules/`, the SQLite file, and `uploads/`.

### Live updates and tracking

- One SignalR connection opens after login and closes on logout. The server puts each connection into the groups for the contracts that user belongs to, so a browser can never listen to a contract it is not on. The events only say "something changed". The browser then refetches through the normal API, where the permission checks apply. A "Reconnecting" notice shows if the connection drops, and the page catches up when it returns.
- A truck's progress is never stored. The server stores when the trip started and how long it takes, and the percent, miles left, and ETA are calculated from that. Two screens always agree.
- A background service in the server checks every 2 seconds for trips whose time is up, marks them Delivered, frees the driver, and tells the browsers. It works even when nobody has the page open.
- Trips run in **real time**, and only drive time counts (loading at the pickup and dumping at the destination are not included). The estimate is the road distance divided by an average truck speed (50 mph up to 150 miles, 55 mph beyond), so Manti to Ephraim is about 10 minutes and Denver to Salt Lake is about 8 hours. When a dispatcher starts a trip they can type their own minutes.
- The map draws each load's road route and moves the truck along it by the trip's progress, using the same calculation as the progress bars, so the two always agree. The "near Ephraim" label and the town ticks on the progress bar are still estimated along the straight line between the two towns.

### Documents

Each load can hold PDF, PNG, or JPG files up to 5 MB, labeled Rate Confirmation, Bill of Lading, or Proof of Delivery. The server checks the size, the extension, and the file's first bytes (so a renamed `.exe` is rejected), saves the file under a random name in `server/uploads/`, and checks contract membership again on every download.

## Database

SQLite with EF Core migrations. The migrations in `server/Data/Migrations` are applied automatically at startup, so there is nothing to configure. To add a migration after changing the model:

```bash
cd server
dotnet tool restore                          # installs the pinned dotnet-ef 8 tool
dotnet ef migrations add MyChange -o Data/Migrations
```

Tables: `AspNetUsers` (Identity, with the role and name), `Contracts`, `ContractMembers`, `Drivers`, `Loads`, `Bids`, `LoadDocuments`.

## Known limitations

See [FEATURE_SUMMARY.md](FEATURE_SUMMARY.md) for the full list. The main ones: loads run between a built-in list of 69 towns and cities (no address lookup), the truck moves along a real road route on the map but by a timer (it is not GPS), and the maps need an internet connection.
