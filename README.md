<p align="center"><img src="docs/banner.jpg" alt="Dastarkhwan restaurant ordering and reservation app" width="100%"></p>

# 🍛 Dastarkhwan: Restaurant Ordering & Reservation App

A full-stack restaurant app. Customers order food and book tables from their phones, and the manager runs orders, reservations and the menu from a live dashboard.

**React Native (Expo) · Node.js · Express · MongoDB · JWT**

▶️ [Watch the demo](https://youtu.be/YJK7HI-pY0Q) · 📱 [Install the Android app (APK)](https://expo.dev/accounts/9315/projects/restaurant-app-mvp/builds/cdb25837-8d24-4317-8d75-af3dd35c9ab2) · 🛒 [Get the full project](https://sikanderdev.gumroad.com/l/dastarkhwan-a2) · ✉️ [Custom app work](mailto:sikanderhayat.dev@gmail.com)

## Features

**For customers**
- Browse the menu by category, search it and sort it by price or name
- Cart with promo codes, dine-in or takeaway orders
- Pay with **JazzCash**, **EasyPaisa** or cash; the order is placed only after the payment succeeds
- Real dish photos on the menu
- Live order tracking: Pending → Preparing → Ready → Served
- Table reservations, with booked time slots blocked automatically
- Favourites, saved login and dark mode

**For the restaurant manager**
- One dashboard for incoming orders, reservations and the menu
- Move orders through each stage with one tap
- Show or hide menu items instantly

**Under the hood**
- React Native (Expo), React Navigation, Context + `useReducer`, custom hooks
- Node.js + Express REST API with MongoDB (Mongoose)
- Secure login with bcrypt and JWT, with customer and manager roles
- Prices are totalled on the server, and double bookings are blocked (409)
- Payments are checked on the server: the amount comes from the database, and one payment can pay for only one order
- Live server on Netlify (Express as a serverless function) and an Android APK built with EAS Build
- Postman collection, SRS documents, UML diagrams and automated tests

## Payments: JazzCash and EasyPaisa

On the order summary the customer picks **Cash**, **EasyPaisa** or **JazzCash**. For a wallet, they enter the mobile number and MPIN and tap **Pay**. The server works out the bill itself, records the payment, and returns a transaction ID. **Place order** is accepted only with a successful, unused payment.

- **Test mode (default):** no wallet keys are needed. Any `03XXXXXXXXX` number and any 4-digit MPIN work, and no real money moves. This is what the live server uses.
- **Sandbox mode:** add your JazzCash / EasyPaisa sandbox keys to `server/.env` (see `server/.env.example`), and the server calls the real sandbox APIs instead.

| Menu with photos | Cart | JazzCash details | Payment successful |
|---|---|---|---|
| ![Menu](docs/screenshots/payments/11-menu-with-photos.png) | ![Cart](docs/screenshots/payments/12-cart-dine-in.png) | ![JazzCash details](docs/screenshots/payments/13-jazzcash-details.png) | ![JazzCash paid](docs/screenshots/payments/14-jazzcash-paid.png) |

## Live server and Android app

- **API:** `https://dastarkhwan-sikander-9315.netlify.app/api` (try `/api/health`). The Express app runs as a Netlify Function (`server/netlify/functions/api.js`, `server/netlify.toml`).
- **APK:** [install page on Expo](https://expo.dev/accounts/9315/projects/restaurant-app-mvp/builds/cdb25837-8d24-4317-8d75-af3dd35c9ab2). Release builds use the live API; `npx expo start` uses the server on your own laptop (`src/api/client.js`).
- **Build a new APK:** `npx eas-cli build -p android --profile apk`
- **Deploy the server:** from `server/`, run `npx netlify-cli deploy --prod` (set `MONGO_URI` and `JWT_SECRET` in the Netlify site settings).
- **Try it without Atlas:** `cd server && npm install && npm run demo` starts an in-memory MongoDB with the seed data.

---

## Getting started (server + app)

### Step 1: Start the server (laptop)

Requirements: Node.js LTS, a MongoDB database (MongoDB Atlas free cluster, or MongoDB Community Server on the laptop).

```bash
cd server
npm install
copy .env.example .env      # Windows (Mac/Linux: cp .env.example .env)
```

Open `server/.env` and fill in the three values:

```
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/restaurant_app?retryWrites=true&w=majority
JWT_SECRET=any-long-random-text
```

(On Atlas, also add your IP under **Network Access**.) Then:

```bash
npm run seed    # fills the database with the A1 data (3 users, 16 menu items, 7 tables)
npm run dev     # starts the server with nodemon on port 5000
```

You should see `MongoDB connected` and `Server running on http://localhost:5000`. Check it at http://localhost:5000/api/health, and on the phone's browser at `http://<laptop-ip>:5000/api/health` (find the IP with `ipconfig`). If Windows asks about the firewall, click **Allow**.

### Step 2: Start the app (second terminal, project root)

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go (phone and laptop on the **same Wi-Fi**), or press `w` to open it in the browser.

### Where to change BASE_URL

`src/api/client.js` is the only place with the server address. By default it uses the laptop IP that Expo already knows (the address in the QR code), so usually nothing needs to change. If you get **"Cannot reach the server"**, type your laptop's IP in `MANUAL_BASE_URL`, e.g. `http://192.168.1.15:5000/api` (Android emulator: `http://10.0.2.2:5000/api`). If you start Expo with `--tunnel`, you must set `MANUAL_BASE_URL`.

### Seeded login details

| Role | Email | Password |
|---|---|---|
| Customer | `customer@dastarkhwan.pk` | `Customer123` |
| Customer 2 | `sara@dastarkhwan.pk` | `Sara12345` |
| Manager | `manager@dastarkhwan.pk` | `Manager123` |

Promo codes: `WELCOME10`, `FEAST20`. Demo: tomorrow 20:00 is fully booked (slot shows "Full").

### API endpoints

| Method | Endpoint | Access | Request body | Response |
|---|---|---|---|---|
| GET | /api/health | Public | – | `{ status: "ok", time }` |
| POST | /api/auth/register | Public | fullName, email, password, role | 201 token + user · 409 email exists |
| POST | /api/auth/login | Public | email, password | token + user · 401 |
| GET | /api/auth/me | Logged in | – | current user |
| GET | /api/menu | Public | – (query `category`, `search`) | menu items |
| GET | /api/menu/:id | Public | – | one item · 404 · 400 bad id |
| POST | /api/menu | Manager | name, price, category, … | 201 item · 400 · 401 · 403 |
| PUT | /api/menu/:id | Manager | fields to change | updated item |
| DELETE | /api/menu/:id | Manager | – | `{ message }` |
| GET | /api/tables | Public | – | tables |
| POST | /api/orders | Customer | items [{id, quantity, note}], type, tableId / pickupTime, promoCode | 201 order (server-calculated total) |
| GET | /api/orders/my | Customer | – | own orders |
| GET | /api/orders | Manager | – | all orders |
| PATCH | /api/orders/:id/status | Manager | status | updated order · 400 if not next step |
| PATCH | /api/orders/:id/cancel | Customer | – | cancelled (only while Pending) |
| POST | /api/reservations | Customer | tableId, date, time, partySize, name, phone | 201 · 409 table already booked |
| GET | /api/reservations/availability?date= | Customer | – | booked {table, time} |
| GET | /api/reservations/my | Customer | – | own bookings |
| GET | /api/reservations | Manager | – | all bookings |
| PATCH | /api/reservations/:id | Manager | status (Accepted / Declined) | updated booking |
| PATCH | /api/reservations/:id/cancel | Customer | – | cancelled booking |

Import [`A2/restaurant-api.postman_collection.json`](A2/restaurant-api.postman_collection.json) into Postman and click **Run**: it logs in first and saves the tokens, then tests every endpoint, including requests that should fail (401, 403, 400, 404, 409).

### Common errors

| Error | What to check |
|---|---|
| Cannot reach the server / Network request failed | Server running (`npm run dev`)? Same Wi-Fi? Firewall allows port 5000? Laptop IP changed? |
| MongoServerSelectionError | Atlas → Network Access → add your IP; check user/password in `MONGO_URI`. |
| MONGO_URI and JWT_SECRET must be set | You did not create `server/.env` from `.env.example`. |
| 401 on every request | Log out and log in again (token expires after 1 day). |

### Screenshots

See [Screenshots](#7-screenshots) below, or the [`docs/screenshots/`](docs/screenshots) folder.

### Demo video

▶️ [Watch on YouTube](https://youtu.be/YJK7HI-pY0Q) (about 2 minutes): customer login, menu and search, cart and promo code, placing and tracking an order, table reservation, and the manager updating the order.

---

## Author and ownership

Designed and built by **Sikander Hayat** ([@zacka0334-svg](https://github.com/zacka0334-svg)), mobile and full-stack developer.

© 2026 Sikander Hayat. All rights reserved. See [`LICENSE`](LICENSE). For licensing or custom work: sikanderhayat.dev@gmail.com

---

# Course submission: Mobile Application Development, Fall 2026

**Student:** Sikander Hayat · **Reg No:** 9315  
**Assignments:** A1 Restaurant App MVP (frontend) · **A2 Restaurant App with Server and Database**

In **A2** the app talks to a **Node.js + Express server** with a **MongoDB** database, so every phone sees the same menu, orders and bookings.

| Deliverable | Location |
|---|---|
| **A2** SRS_v2, diagrams, Postman collection | [`A2/SRS_v2.pdf`](A2/SRS_v2.pdf), [`A2/diagrams/`](A2/diagrams), [`A2/restaurant-api.postman_collection.json`](A2/restaurant-api.postman_collection.json) |
| **A2** Backend (Express + MongoDB) | [`server/`](server) (config, models, routes, controllers, middleware) |
| **A2** App ↔ server code | [`src/api/client.js`](src/api/client.js), [`src/hooks/useApi.js`](src/hooks/useApi.js) |
| A1 SRS and UML | [`A1/SRS.pdf`](A1/SRS.pdf), [`A1/UML/`](A1/UML) |
| Screenshots and demo video | [`docs/screenshots/`](docs/screenshots) · ▶️ [Demo on YouTube](https://youtu.be/YJK7HI-pY0Q) · [`docs/demo-video.mp4`](docs/demo-video.mp4) |
| JazzCash / EasyPaisa payments (test + sandbox) | [`server/controllers/paymentController.js`](server/controllers/paymentController.js), [`src/screens/OrderSummaryScreen.js`](src/screens/OrderSummaryScreen.js), [screenshots](docs/screenshots/payments) |
| Live server and APK | [Live server and Android app](#live-server-and-android-app) |
| Tests | [`__tests__/`](__tests__) (app), [`server/tests/`](server/tests) (server rules) |

---

# A1 (Assignment 1) documentation

![A1 menu](docs/screenshots/02-menu.jpg)

## 1. Installation and running (A1)

**Requirements**

- **Node.js 20.19.4 or newer** (Node 22 LTS recommended). Check it with `node -v`.
- npm (comes with Node).
- **Expo Go** app on your phone (Play Store / App Store), *or* Android Studio with an Android emulator.
- The project targets **Expo SDK 57** (React Native 0.86, React 19.2).

**Steps**

```bash
git clone https://github.com/zacka0334-svg/restaurant-app-mvp.git
cd restaurant-app-mvp
npm install
npx expo install --check   # optional: makes sure native package versions match the SDK
npm start                  # same as: npx expo start
```

**Run it**

- **On a phone (Expo Go):** connect the phone and computer to the same Wi-Fi, then scan the QR code in the terminal. Android: scan it with the Expo Go app. iPhone: scan it with the Camera app.
- **On an Android emulator:** start an emulator from Android Studio (Device Manager), then press **`a`** in the Expo terminal (or run `npm run android`).
- **iOS simulator (macOS only):** press **`i`**.
- If the phone cannot connect over Wi-Fi, run `npx expo start --tunnel`.

> If Expo Go says the project's SDK is not supported, your Expo Go app is newer or older than SDK 57. Upgrade the project with `npx expo install expo@latest && npx expo install --fix`.

**Tests**

```bash
npm test
```

## 2. Mock login credentials

| Role | Email | Password |
|---|---|---|
| Customer | `customer@dastarkhwan.pk` | `Customer123` |
| Manager | `manager@dastarkhwan.pk` | `Manager123` |

You can also sign up new accounts (as Customer or Manager); they are saved on the device.

**Promo codes:** `WELCOME10` (10 % off) and `FEAST20` (20 % off).

**Demo tip:** tomorrow at **20:00** every table is booked, so that slot is always disabled ("Full") on the Reservation screen. Tomorrow at 19:00 only the large tables are booked, so that slot becomes disabled when the party size is above 4.

## 3. Project structure

```
restaurant-app-mvp/
├── App.js                      # Providers + loading gate + navigator
├── A1/
│   ├── SRS.pdf                 # Question 1
│   └── UML/                    # Question 2 (PNG diagrams)
├── __tests__/                  # Jest tests for cartReducer and pricing
├── docs/screenshots/
└── src/
    ├── components/             # MenuItemCard (React.memo), ui kit, StatusStepper, LoadingScreen
    ├── context/                # Auth, Theme, Cart, Orders, Menu, Reservations providers + hooks
    ├── data/                   # users.js, menu.js, tables.js, promoCodes.js (mock data)
    ├── hooks/                  # useForm, useDebounce, useReservation, usePersistentReducer
    ├── navigation/             # AppNavigator (stack + tabs), navigationRef
    ├── reducers/               # cartReducer, ordersReducer, menuReducer, reservationsReducer
    ├── screens/                # one file per screen
    ├── theme/colors.js         # light + dark palettes (single theme file)
    └── utils/pricing.js        # SERVICE_CHARGE_RATE, SALES_TAX_RATE, computeTotals
```

**Navigation:** a root native stack (`Login`, `Main`) → bottom tabs → a nested stack per tab.
- **Customer tabs:** Menu, Cart (with live badge), Reserve, Orders, Profile.
- **Manager tabs:** Dashboard, Profile. The Dashboard tab only exists when `user.role === 'manager'`.

## 4. Hooks used on each screen

| Screen / module | useState | useEffect | useRef | useContext (via custom consumer hooks) | useReducer | useMemo | useCallback | React.memo | Custom hooks |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| LoginScreen (Q3, Q6, Q9) | ✅ mode, showPassword, isSubmitting | | | ✅ useAuth, useTheme | | | ✅ goHome | | `useForm` |
| MenuScreen (Q4, Q5, Q8) | ✅ loading, error, refreshing, category, sort, favourites, query, recents, back-to-top | ✅ load on mount + cleanup, recents, header title | ✅ search input, FlatList, render counter, previous query, request | ✅ useTheme, useCart, useMenu | (dispatch to cart) | ✅ visibleItems, quantities | ✅ handleAdd, handleToggleFavourite, renderItem | uses MenuItemCard | `useDebounce` |
| MenuItemCard | | | | ✅ useTheme | | | | ✅ | |
| ProfileScreen (Q6) | | | | ✅ useAuth, useTheme, useCart | | | | | |
| CartScreen (Q7, Q10) | ✅ promo input/error, order type, table, pickup time | | | ✅ useCart, useTheme | ✅ cartReducer via CartProvider | ✅ subtotal, pickup times | | | |
| OrderSummaryScreen (Q8) | ✅ isPlacing | | | ✅ useCart, useOrders, useAuth, useTheme | | ✅ totals | | | |
| ReservationScreen (Q9) | ✅ showConfirm | | | ✅ useTheme | | | | | `useReservation` |
| OrderTrackingScreen (Q10) | ✅ now | ✅ 2 × setInterval + cleanup | | ✅ useOrders, useTheme | | | | | |
| MyOrdersScreen | | | | ✅ useOrders, useAuth, useTheme | | ✅ myOrders | | | |
| ManagerDashboardScreen (Q10) | ✅ tab, showAll, priceDrafts | | | ✅ useOrders, useReservations, useMenu, useTheme | | ✅ lists | | | `useForm` |
| Context providers | ✅ user, isDark | | | | ✅ cart, orders, menu, reservations, users | ✅ context values | ✅ actions | | `usePersistentReducer` |
| `useForm` | ✅ values, errors | | | | | ✅ isValid | ✅ handlers | | – |
| `useDebounce` | ✅ | ✅ timer + cleanup | | | | | | | – |
| `useReservation` | ✅ date, time, party, table, contact, errors | | | ✅ useAuth, useReservations | | ✅ slots, tables, my list | ✅ actions | | – |
| `usePersistentReducer` | ✅ isHydrated | ✅ load + save AsyncStorage | | | ✅ | | | | – |

## 5. Question notes

### Q4: What if the filtering effect's dependency array is empty?

In Question 4 the list was filtered in `useEffect(() => setFilteredItems(...), [selectedCategory, menuItems])`. If that array were left empty (`[]`), the effect would run only once, right after the first render. At that moment `menuItems` is still the empty array (the 1.5 s "fetch" hasn't finished), so `filteredItems` would stay empty. The list would show nothing even after the data arrives. Tapping a category chip would change `selectedCategory`, but the effect would never run again, so the list would not react. The code would also read stale values from the first render (a stale closure). The array tells React *when* to re-run the effect, so it must list every value the effect reads.

### Q5: Why a ref does not re-render but state does

The comment in `MenuScreen.js` explains it. `ref.current` is a plain mutable box that React does not watch, so changing it (the render counter, the debounce timer id, the previous query) never schedules a render. `setState` tells React the UI may be out of date, so React re-renders. Counting renders with state would therefore cause an infinite loop.

### Q6: Why Context instead of prop drilling

The logged-in user and the theme are needed by almost every screen: the navigator, headers, cards, profile and dashboard. With prop drilling, every screen and every intermediate component (including navigators that don't use the data) would have to accept and pass on `user`, `isDark` and `toggleTheme`. That is noisy and fragile when the tree changes. Context lets any component read the value directly with `useAuth()` / `useTheme()`, and those hooks throw a clear error if used outside their provider.

**Drawback:** every component that consumes a context re-renders whenever the context value changes. For example, toggling the theme re-renders all consumers, even ones that only use `colors` for a border. We reduce this by memoising provider values with `useMemo` and by keeping separate contexts (Auth, Theme, Cart, Orders…) so an unrelated change doesn't re-render everything.

### Q7: Cart reducer test cases

Automated versions of all of these are in `__tests__/cartReducer.test.js` (run with `npm test`). Each test deep-freezes the input state to prove the reducer never mutates it.

| # | Action | Initial state | Expected state |
|---|---|---|---|
| 1 | `ADD_ITEM` Karahi (Rs 1800) | `items: []` | `items: [{Karahi, qty 1, note ''}]` |
| 2 | `ADD_ITEM` Karahi | `items: [{Karahi, qty 1}]` | `items: [{Karahi, qty 2}]` (no duplicate line) |
| 3 | `INCREMENT` m5 | `[{Karahi, qty 2}]` | `[{Karahi, qty 3}]` |
| 4 | `DECREMENT` m5 | `[{Karahi, qty 1}, {Lassi, qty 2}]` | `[{Lassi, qty 2}]` (line removed at 0) |
| 5 | `REMOVE_ITEM` m5 | `[{Karahi, qty 4}, {Lassi, qty 1}]` | `[{Lassi, qty 1}]` |
| 6 | `UPDATE_NOTE` m5 "no onions" | `[{Karahi, note ''}]` | `[{Karahi, note 'no onions'}]` |
| 7 | `APPLY_PROMO` "feast20" | `promoCode: null, discountPercent: 0` | `promoCode: 'FEAST20', discountPercent: 20` |
| 8 | `APPLY_PROMO` "FREEFOOD" | `promoCode: null, discountPercent: 0` | same state object (invalid code rejected; screen shows error) |
| 9 | `REMOVE_PROMO` | `promoCode: 'WELCOME10', discountPercent: 10` | `promoCode: null, discountPercent: 0` |
| 10 | `CLEAR_CART` | 3 × Karahi + FEAST20 | `{ items: [], promoCode: null, discountPercent: 0 }` |
| 11 | unknown action | any state | same state object |

### Q7: `useReducer` vs `useState` for the cart

The cart has many related values (items, quantities, notes, promo code, discount) and eight different ways they can change. With `useReducer`, every transition lives in one pure, testable function. Screens only `dispatch` intent (`INCREMENT`), and rules like "decrement to zero removes the item" are written once instead of in every button handler. With `useState` the same logic would be scattered across the Menu and Cart screens and would be easy to get out of sync. `useState` would have been enough for a cart that only held a list of item ids with no quantities, notes or promo codes.

### Q8: When *not* to use `useMemo` and `useCallback`

Don't use them by default. Each one costs memory and a dependency comparison on every render, and makes code harder to read. Skip `useMemo` for cheap calculations (adding two numbers, filtering a 10-item array) and for values that are only used once in the same component. Skip `useCallback` for handlers passed to plain elements (`<Pressable onPress>`) or to children that are not wrapped in `React.memo`: a stable reference only helps when something compares it. Never use them to "fix" a bug: correctness must not depend on memoisation. Measure first (React DevTools Profiler, console logs). Optimise only where a slow calculation or a large memoised list is actually re-rendering needlessly, as with `MenuItemCard` here.

**How to see the optimisation (screenshots for Q8):** open the Metro terminal or the debugger console. With `React.memo` + `useCallback` in place, tapping one heart logs only one line, e.g. `[MenuItemCard] render: Mutton Biryani`. For the "before" screenshot, temporarily change the last line of `src/components/MenuItemCard.js` to `export default MenuItemCard;` (no memo): now every visible card logs on each tap.

## 6. Full test flow (Question 10)

1. Sign up as a new customer, which lands you on Menu.
2. Browse the categories, search "karahi" (note the render counter), sort by price, and add some items.
3. On Cart: change quantities, add "no onions", apply `FEAST20`, choose Dine-in and a table, then tap Review order.
4. On Order Summary: check the totals, then tap Place order.
5. On Order Tracking: watch Pending → Preparing (10 s) → Ready (20 s) → Served (30 s).
6. Place a second order, then open Reserve: pick tomorrow, see that 20:00 is disabled, book 19:00, confirm in the modal, and see the booking under My reservations.
7. Open Profile: toggle dark mode, then log out.
8. Log in as `manager@dastarkhwan.pk`: on Orders, move the customer's order forward; on Bookings, accept the booking; on Menu, add an item, edit a price and switch a dish to unavailable.
9. Log back in as the customer: the menu change is visible immediately and the order shows the manager's status. Close and reopen the app: the data is still there (AsyncStorage).

## 7. Screenshots

All screenshots are from the app running on an Android phone in Expo Go.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/01-login-error.jpg" width="200"><br><b>Q3</b> Login error alert</td>
    <td align="center"><img src="docs/screenshots/02-menu.jpg" width="200"><br><b>Q4</b> Menu, specials, header count</td>
    <td align="center"><img src="docs/screenshots/03-search-karahi.jpg" width="200"><br><b>Q5</b> Debounced search</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/04-search-typing.jpg" width="200"><br><b>Q5</b> Search input focused</td>
    <td align="center"><img src="docs/screenshots/05-reservation-disabled-slot.jpg" width="200"><br><b>Q9</b> Disabled slot (20:00 Full)</td>
    <td align="center"><img src="docs/screenshots/06-order-tracking.jpg" width="200"><br><b>Q10</b> Order tracking</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/07-my-orders.jpg" width="200"><br><b>Q10</b> My orders</td>
    <td align="center"><img src="docs/screenshots/08-manager-orders.jpg" width="200"><br><b>Q10</b> Manager: orders</td>
    <td align="center"><img src="docs/screenshots/09-manager-bookings.jpg" width="200"><br><b>Q10</b> Manager: bookings</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/10-manager-menu.jpg" width="200"><br><b>Q10</b> Manager: menu management</td>
    <td></td>
    <td></td>
  </tr>
</table>

## 8. Demo video

▶️ [Watch on YouTube](https://youtu.be/YJK7HI-pY0Q) or [docs/demo-video.mp4](docs/demo-video.mp4) (about 2 minutes). It shows the complete flow: customer login, menu and search, cart and promo code, placing and tracking an order, table reservation, and the manager updating the order.
