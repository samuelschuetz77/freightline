# FreightLine: Freight Line Management App

**Advanced Front-End Final Project: Proposal and Planning**
Student: Samuel Schuetz

---

## Part 1: Project Selection and Required Features

### My choice

I am building **Option 3: Project Management Board**, with a freight theme.

FreightLine is a demo app. Someone who wants something shipped (a **shipper**) posts a load. Trucking companies (**carriers**) bid on it through their **dispatcher**. The dispatcher assigns a driver and follows the truck until it is delivered. Each load moves through stages, has an owner, and has a deadline, which is exactly what a project board is built for. I also get to build the parts I care most about: bidding, a live progress bar for each truck, and a small documents area.

This is a class demo. It does not arrange, insure, or pay for any real shipment.

### Words used in this app

| Option 3 term | In FreightLine |
|---|---|
| Project | **Contract**: a delivery run or lane (for example "Acme Foods: Denver to Salt Lake") that holds many loads |
| Task | **Load**: one shipment from an origin to a destination |
| Assignee | **Driver**: a member of the dispatcher's team who has a truck. Drivers are records the dispatcher manages, not logins |
| Status | Posted, Bidding, Booked, In Transit, Delivered |
| Priority | Hot, Standard, Flexible |
| Due date | Delivery deadline |
| Users | **Shipper** (owns contracts, posts loads, accepts bids) and **Dispatcher** (bids, assigns drivers, starts trips) |

### Rules of the domain

1. A load moves forward through its statuses: Posted, Bidding, Booked, In Transit, Delivered.
2. A load can get many bids, but only one can be accepted.
3. Only a contract's shipper can post loads in it or accept bids. Only dispatchers on the contract can bid, assign drivers, or start trips.
4. A driver can be on one trip at a time.
5. A trip cannot start until a driver is assigned.
6. A contract's completion is its delivered loads divided by all its loads.
7. A dispatcher must be added to a contract before its loads show on their Load Board.
8. A dispatcher sees only their own bids. The shipper sees every bid on their loads.
9. After a bid is accepted, only the winning dispatcher can assign a driver or start the trip, and only with their own drivers.

### Real or fake?

FreightLine is a real full-stack app: real accounts, a real database, and permissions the server enforces. The only fake part is the truck, which moves on a timer. Demo data comes from a seed file, not from the frontend.

### Required features and how each will work

| Required feature | How it will work |
|---|---|
| **Authentication and protected project access** | Users sign up or log in with email and password. Every page except login sits behind a protected route, and the server also checks every request. A user only gets data from contracts they belong to. Opening someone else's contract shows "No access". |
| **Create, edit, delete projects** | The Contracts page shows cards with name, customer, load count, and a progress bar. **New Contract** (shippers only) opens a short form. Edit and Delete are in each card's menu. Delete asks for confirmation and is blocked while a load is In Transit. A switcher in the board header jumps between contracts. |
| **Create, edit, delete tasks** | **Post Load** opens a form: title, description, commodity, origin, destination, pickup date, delivery deadline, weight, rate, and priority. New loads start as Posted. A load can be edited until it is Booked. Delete asks for confirmation. |
| **Assign tasks to team members** | On a Booked load, the dispatcher picks a driver. The picker shows each driver's truck and disables drivers already on a trip. The card then shows the driver's name. |
| **Status, priority, due dates** | Every load has all three. Priority is a colored chip. The deadline shows on the card and turns red when the load is overdue. |
| **Board view by status** | Five columns, one per status, each with a count. Cards show route, priority, rate, deadline, and driver. On a phone the columns scroll sideways. |
| **Change statuses** | Each card has a **Move to** menu with only the legal next status. Some moves need something first (Booked needs an accepted bid, In Transit needs a driver), and the menu says what is missing. Placing the first bid moves a load to Bidding by itself, and arrival moves it to Delivered. |
| **Filter by at least two properties** | A filter bar for status, priority, driver, and city search. Filters are saved in the URL, so a refresh keeps them. |
| **Statistics and completion %** | Each contract and the Dashboard show **Total**, **Completed** (Delivered), **In progress** (Booked plus In Transit), **Overdue** (past deadline, not Delivered), and **Completion %** with a progress bar. Each contract also shows **booked revenue** (the total of accepted bids). All numbers are calculated from the stored loads. |
| **Two users on a shared project** | The shipper adds a dispatcher to a contract by email. Both see the same board, and a change by one shows up on the other's screen without a refresh. |
| **Persistent data** | Everything is stored in a SQLite database through the ASP.NET Core API: contracts, loads, bids, drivers, and document records. Demo data loads on first start. It all runs on localhost. |

### Extra features (bonus candidates)

These come after the required features work. The final gives up to 10 bonus points for them. The live board updates between two accounts also count as real-time collaboration.

- **Load Board and bidding.** Dispatchers see open loads on a Load Board and place one bid per load (a new bid replaces the old one). The shipper sees bids from lowest to highest and accepts one. The other bids become Rejected, and the load becomes Booked.
- **Live tracking.** Start Trip shows a progress bar with percent done, miles left, and ETA. The truck's position is calculated from the trip's start time, so every screen agrees. A map (react-leaflet with OpenStreetMap) is a stretch goal.
- **Documents.** Each load can hold PDF, PNG, or JPG files up to 5 MB, labeled Rate Confirmation, Bill of Lading, or Proof of Delivery. The list shows name, type, and uploader, with download and delete.

---

## Part 2: User Workflows and Acceptance Tests

### Workflow 1: Post a load and accept a bid

**Goal:** A shipper wants a load hauled at a fair price.

**Steps:**
1. The shipper logs in and opens a contract.
2. They click **Post Load**, fill in the form, and save. The card appears in Posted.
3. The dispatcher, who was added to the contract earlier and is on another browser, sees it on the Load Board and clicks **Place Bid** with $1,850.
4. The load moves to Bidding on both screens.
5. The shipper opens the load, reviews the bids, and clicks **Accept**.

**Result:** The load is Booked, the accepted bid is Accepted, and the other bids are Rejected.

**If something goes wrong:**
- A required field is empty, or the deadline is before the pickup date: the form shows an error on that field and saves nothing.
- The bid is blank, zero, or negative: the bid form rejects it.
- The load was already booked: the app says "This load is no longer open" and refreshes the list.
- The save fails: the form keeps what was typed and shows a retry message.

### Workflow 2: Assign a driver and track the trip

**Goal:** A dispatcher wants to move a booked load and watch it.

**Steps:**
1. The dispatcher opens a Booked load and clicks **Assign**, then picks an available driver.
2. They click **Start Trip**. The load moves to In Transit.
3. The progress bar fills in, showing percent done and ETA. The shipper sees the same bar on their screen.
4. When the time is up, the load becomes Delivered.

**Result:** The load is in the Delivered column, the driver is free again, and the contract's completion % goes up.

**If something goes wrong:**
- No driver is free: the picker says every driver is on a trip.
- No driver is assigned: **Start Trip** is disabled and a tooltip says why.
- The connection drops: a "Reconnecting" banner appears. Afterward the app reloads the load, and the bar is correct right away because it is based on the start time.

### Workflow 3: Attach a document to a load

**Goal:** A user wants a load's paperwork stored with it.

**Steps:**
1. The user opens a load and goes to Documents.
2. They click **Upload**, pick a type such as Bill of Lading, and choose a PDF.
3. They click Save.

**Result:** The file appears in the list, and both users on the contract can download it.

**If something goes wrong:**
- The file is the wrong type or over 5 MB: the form says which rule it broke and uploads nothing.
- The upload fails: an error message appears and the list stays the same.

### Acceptance tests

| # | Test | It passes when |
|---|---|---|
| 1 | Sign-in protection | Opening `/contracts` while signed out goes to the login page. After logging in, the user lands on `/contracts`. |
| 2 | Contract access | A signed-in user who is not on a contract opens its URL and sees "No access". The data is not returned. |
| 3 | Create and keep a load | A valid Post Load form adds a card to Posted. It is still there after a refresh and after logging out and back in. |
| 4 | Form validation | A delivery deadline earlier than the pickup date shows an error on that field and saves nothing. |
| 5 | Two accounts, one project | With the shipper and dispatcher on two browsers, the dispatcher's first bid moves the load to Bidding on the shipper's screen within a few seconds, without a refresh. |
| 6 | Accept a bid | When the shipper accepts one of two bids, the load is Booked, that bid is Accepted, and the other is Rejected. |
| 7 | Driver availability | A driver on a trip is disabled in the picker. After the trip ends, that driver can be assigned again. |
| 8 | Dashboard stats | A contract has 4 loads: 1 Delivered, 1 In Transit, 1 Posted past its deadline, and 1 Posted. It shows Total 4, Completed 1, In progress 1, Overdue 1, Completion 25%. |
| 9 | Filters | Setting Status to Booked and Priority to Hot shows only loads matching both, and both appear in the URL. |
| 10 | Illegal status change | Trying to move a Posted load straight to Delivered is refused and its status stays the same. |
| 11 | Live progress | After Start Trip, the bar increases until 100%, then the load shows Delivered. |
| 12 | Documents | A 1 MB PDF uploads and appears in the list. A 10 MB file is rejected with a size message. |
| 13 | Failed request | With the network off, loading the board shows an error with a Retry button, not a blank page. Retry works once the network is back. |

---

## Part 3: Application Structure and Navigation

### A. Pages and navigation

React Router handles all navigation. Only the login and sign-up pages are public. Everything else sits behind a protected route, and dispatcher-only or shipper-only pages also have a role check. The top bar links to Dashboard, Contracts, Load Board, and Fleet (shippers do not see the last two). Cards open details, and a Back link returns to the board.

| Route | Page | What it is for | Main actions |
|---|---|---|---|
| `/login`, `/signup` | Login and Sign up | Get into the app | Log in, create an account |
| `/` | Dashboard | The five stats across my contracts, plus trucks in transit with progress bars | Open a load or contract |
| `/contracts` | Contracts | My contracts with progress | Create, edit, delete, open |
| `/contracts/:id` | Contract Board | Stats, filters, and the five-column board | Post load, move status, filter, add member |
| `/contracts/:id/loads/:loadId` | Load Detail | One load: details, bids, driver, tracking, documents | Bid, accept, assign, start trip, upload, edit, delete |
| `/loads` | Load Board | Open loads to bid on (dispatchers) | Search, place bid |
| `/fleet` | Fleet | Drivers, trucks, and who is free (dispatchers) | Add, edit, remove a driver |
| `*` | Not Found | Friendly 404 | Go to Dashboard |

### B. Reusable components

| Component | Responsibility |
|---|---|
| `LoadCard` | Shows one load on the board, with its Move to menu |
| `BoardColumn` | One status column: header, count, and its cards |
| `FilterBar` | Status, priority, driver, and search controls, kept in the URL |
| `StatsStrip` | The five stats and the completion bar |
| `LoadForm` | Create and edit a load, with validation |
| `BidPanel` | Bid list, bid form for dispatchers, Accept button for shippers |
| `DriverPicker` | Drivers with truck info and availability |
| `TruckProgress` | Progress bar with percent, miles left, and ETA |
| `DocumentList` | Files for a load, with upload and download |
| `StatusBadge`, `PriorityChip` | Small labels reused everywhere |
| `ProtectedRoute`, `RoleGuard` | Send signed-out users to login and block pages the role cannot use |
| `ToastProvider` | Success and error messages |

### C. Interface planning

- **Layout:** a top navigation bar, centered pages, and a full-width board.
- **Style:** clean and simple. Dark header, light background, white cards, and one accent color. Status colors are the same on every page.
- **What stands out:** the deadline, priority chip, and progress bar. Overdue loads get a red border.
- **Screen sizes:** built mobile first with Tailwind. The board's columns scroll sideways on phones, and forms stack into one column.
- **Feedback:** a toast on every save or failure, errors under form fields, loading placeholders, a helpful message when a list is empty, an error with Retry when a request fails, and a confirmation before any delete.

---

## Part 4: Technical Architecture and Data Planning

### A. Technical plan

| Technology | How I will use it |
|---|---|
| **React + TypeScript** | Typed components. Shared types for `Load`, `Contract`, `Bid`, and `Driver`. Status is a union type, so a wrong value will not compile. |
| **Tailwind CSS** | All styling and the responsive layout. |
| **React Router** | The routes in Part 3, a protected layout route for login, and a role guard for role-specific pages. |
| **TanStack Query** | `useQuery` loads contracts, loads, bids, drivers, and documents from the API. `useMutation` handles create, edit, delete, bids, assigning, starting trips, and uploads. A successful mutation refreshes the related queries, and failures show an error. |
| **State management** | `useState` for form fields and menus. URL search params for filters. Context for the signed-in user and for toasts. |
| **Forms** | Controlled inputs with Zod rules: required fields, positive amounts, deadline after pickup, email format. Errors show under each field. |
| **Authentication** | ASP.NET Core Identity for sign up, log in, and log out, with a cookie session the app restores on reload. A user's role (Shipper or Dispatcher) is saved on their account. |
| **Backend and persistence** | An ASP.NET Core Web API with Entity Framework Core and a SQLite database (see 4C). |
| **WebSockets** | SignalR, which runs on WebSockets. The server tells the browsers on a contract when a load or bid changes, and the app refreshes that data. The connection is closed when a page unmounts and on logout. Optional for this project, but it is what makes the two-account board live. |

### B. Data planning

| Table | Main fields |
|---|---|
| `Users` | id, name, email, password hash, role (`Shipper` or `Dispatcher`). Managed by ASP.NET Core Identity |
| `Contracts` | id, name, customer, description, start date, end date, owner (a shipper) |
| `ContractMembers` | contract, user |
| `Drivers` | id, name, truck number, trailer type, dispatcher |
| `Loads` | id, contract, title, description, commodity, origin and destination (city, state, lat, lng), pickup date, due date, weight, posted rate, priority, status, driver, accepted bid, trip start time, trip length, delivered time |
| `Bids` | id, load, dispatcher, amount, note, status (`Pending`, `Accepted`, `Rejected`) |
| `LoadDocuments` | id, load, type, file name, stored file path, uploaded by, time |

**How they connect:** a shipper owns many contracts. Contracts and users are linked by `ContractMembers`, which is what makes a project shared. A contract has many loads. A load has many bids and many documents, and at most one driver and one accepted bid. A driver belongs to a dispatcher.

### C. Backend and authentication

- **Backend:** an ASP.NET Core Web API with Entity Framework Core and SQLite. SQLite is a single file, so there is no database to install. EF Core migrations in the repo create the tables.
- **Where the rules live:** the rules from Part 1 are written into the domain classes as methods such as `AcceptBid`, `AssignDriver`, `StartTrip`, and `FinishTrip`. Each one refuses an illegal move, so a controller can call a rule but cannot skip it. Each action runs in one database transaction and checks the load's current status first. If two people act at once, the second gets a clear "already changed" error (409).
- **What the frontend asks for and sends:** contracts, loads, bids, drivers, and documents as JSON over a REST API, called through small typed functions that TanStack Query uses. The frontend also opens one SignalR connection to hear about changes.
- **What is saved permanently:** all seven tables above, plus uploaded files, which go in an `uploads/` folder on the server. A trip's progress is not stored on every tick, because the app calculates it from the start time. A background service in the server checks every few seconds for trips whose time is up, marks them Delivered, frees the driver, and tells the browsers over SignalR. This works even when nobody has the page open.
- **What needs login:** everything except the login and sign-up endpoints. Every endpoint checks that the user is signed in, has the right role, and belongs to the contract. A user who types a contract URL they do not belong to gets a 403 and no data. Adding a dispatcher by email is done by the server and only for the contract's shipper, so nobody can browse other users' emails.
- **How the frontend talks to the backend:** the Vite dev server forwards `/api` and `/hubs` to the ASP.NET Core server, so the browser sees one origin and the login cookie works for both.
- **Running it (localhost only, nothing to buy):** the README will say to install the .NET SDK and Node, run `dotnet run` in `server/` (it creates the SQLite file and loads demo data on first start), then run `npm install` and `npm run dev` in `client/`. It lists two demo accounts, one shipper and one dispatcher, with demo-only passwords, and a short script for testing the main features. No secrets are needed. `.gitignore` covers `bin/`, `obj/`, `node_modules/`, the SQLite file, and `uploads/`.

---

## Part 5: Development Strategy and Challenges

### A. Development order

1. **Setup:** the ASP.NET Core API, SQLite with EF Core migrations, the domain classes, seed data, and the Vite, Tailwind, and Router frontend.
2. **Auth:** sign up, log in, log out, protected routes, role guard.
3. **Contracts:** list, create, edit, delete.
4. **Loads:** post, edit, delete, and cards.
5. **Board:** five columns and the Move to menu, with status rules in the database.
6. **Drivers:** the Fleet page and assigning a driver.
7. **Filters and stats:** the filter bar, the five dashboard numbers, and adding a member to a contract.
8. **Bidding and live updates:** Load Board, bids, Accept, and SignalR updates.
9. **Tracking and documents:** the progress bar, the background service that finishes trips, and the Documents list, then the map and polish.

**Working by the first Code Progress Check-in:** steps 1 to 6. Users can log in, only reach what they are allowed to, manage contracts and loads that persist, see them on the board, change statuses, and assign drivers.

### B. Three biggest challenges

**1. Permissions that actually protect the data.**
- *Why it is hard:* Hiding a button in React is not security. Every API endpoint has to check the user.
- *Plan:* Write one small access check for "signed in, right role, member of this contract" and use it on every endpoint. Test it with three accounts: the shipper, the dispatcher, and an outsider.
- *How I will know it works:* An outsider gets a 403 and no data for a contract that is not theirs, even when calling the API directly (test 2).

**2. Status rules and bidding.**
- *Why it is hard:* Accepting a bid, assigning a driver, and starting a trip each change several things at once, and two people might act at the same time.
- *Plan:* Put each action in the domain classes, run it in one transaction, check the current status first, and build the Move to menu from the same list of legal moves.
- *How I will know it works:* Illegal moves are refused (test 10), exactly one bid is Accepted (test 6), and a driver is never on two trips (test 7).

**3. Live updates and tracking.**
- *Why it is hard:* Two screens must agree, even after a dropped connection, and trips must finish when nobody is looking.
- *Plan:* Calculate progress from the trip's start time instead of storing it. Let a background service finish due trips, and use SignalR only to tell the app when to reload data.
- *How I will know it works:* Two browsers show the same progress, it reaches 100% and flips to Delivered (test 11), and the bid appears live on the other account (test 5).

### C. Priorities

If time runs short, I will work in this order:
1. **Required Option 3 features.** Steps 1 to 7 above.
2. **Bidding and the live progress bar.** They make FreightLine different from a generic board.
3. **Documents**, kept to one upload and a list per load.
4. **The map, drag and drop, and polish.** Only after the required features pass their tests.

The progress bar is the required tracking feature. The map is a bonus.

### D. Demo plan

The final asks for two accounts accessing and updating a shared project. My demo uses two browsers:
1. The shipper and the dispatcher sign in and open the same contract.
2. The shipper posts a load, and it appears on the dispatcher's board.
3. The dispatcher bids, the shipper accepts, and the dispatcher assigns a driver and starts the trip.
4. Both watch the bar until the load is Delivered, and the dashboard numbers change on both screens.
5. A third account that is not on the contract opens its URL and sees "No access".
