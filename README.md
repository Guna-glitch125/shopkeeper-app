# ShopKEeper — Working Prototype (Phase 1 MVP)

This is a real, working web application implementing the **core loop** of your
ShopKEeper idea: shop registration with KYC fields, admin verification, product
listing with expiry control, browse/cart/checkout with the ₹500 minimum order
rule, order lifecycle (place → accept → pickup-lock → deliver), commission
split logic, multi-language UI, and a black & gold theme.

It runs as a **website** that works in any browser (including on your phone),
which is the fastest way for someone with no coding background to see and use
a real version of the app. Later, this same backend logic can power a proper
mobile app (see "Where to go next" at the bottom).

---

## STEP 1 — Install Node.js (one-time setup)

Node.js is the program that runs this app on your computer.

1. Go to **https://nodejs.org**
2. Download the version marked **"LTS"** (Recommended for most users)
3. Run the installer and click Next/Next/Install/Finish (default options are fine)
4. To check it worked: open **Command Prompt** (Windows) or **Terminal** (Mac),
   type the following and press Enter:
   ```
   node -v
   ```
   You should see something like `v20.x.x`. If you see a version number,
   Node.js is installed correctly.

---

## STEP 2 — Get the project folder onto your computer

You should have a folder called **`shopkeeper-app`**. Place it somewhere easy
to find, for example your Desktop:

```
C:\Users\YourName\Desktop\shopkeeper-app      (Windows)
/Users/YourName/Desktop/shopkeeper-app        (Mac)
```

---

## STEP 3 — Open a terminal inside the project folder

- **Windows:** Open the `shopkeeper-app` folder in File Explorer, click on the
  address bar at the top, type `cmd`, and press Enter. A black terminal window
  opens already pointed at the right folder.
- **Mac:** Open Finder, navigate into `shopkeeper-app`, right-click the folder
  and choose "New Terminal at Folder" (or open Terminal and type `cd ` followed
  by dragging the folder into the window, then press Enter).

---

## STEP 4 — Install the app's building blocks

In the terminal you just opened, type exactly this and press Enter:

```
npm install
```

Wait for it to finish (it downloads a few small libraries — Express, EJS,
bcryptjs, multer, lowdb — takes under a minute). You'll see some text scroll
by; that's normal.

---

## STEP 5 — Start the app

Type this and press Enter:

```
npm start
```

You should see:

```
ShopKEeper is running!
Open this in your browser: http://localhost:3000
Admin login -> mobile: 9999999999 / password: admin123
```

**Leave this terminal window open** — closing it stops the app.

---

## STEP 6 — Open the app in your browser

Open Chrome (or any browser) and go to:

```
http://localhost:3000
```

You'll land on the login/registration screen with the black & gold theme.

---

## STEP 7 — Try the full flow yourself

1. **Register Shop A** — click "Register Shop", fill in owner name, mobile,
   password, shop name, license number, Aadhaar number, address. Click
   "Use My Current Location" to auto-fill GPS coordinates (your browser will
   ask permission).
2. **Approve it as Admin** — log out, log in with `9999999999` / `admin123`,
   go to "Admin Panel", click "Approve" next to Shop A.
3. **Log back in as Shop A**, go to "My Products" → "Add Product", fill in
   name, quantity, price, commission, photo, manufacturing/expiry dates,
   description.
4. **Register Shop B** the same way and get it approved by admin.
5. **Log in as Shop B**, go to "Browse Products" — you'll see Shop A's item.
   Click "Add to Cart".
6. Go to "Cart" — you'll see the MRP, commission split into delivery fee +
   platform fee, and the grand total. If the total is below ₹500, checkout is
   blocked with a message (exactly as you specified).
7. Click "Checkout" once the total is ₹500 or more.
8. Go to "My Orders":
   - As **Shop B (buyer)**, you can "Cancel Order" — but only while status is
     "placed".
   - As **Shop A (seller)**, click "Accept Order", then "Mark Picked Up by
     Agent" — once picked up, the buyer's cancel option disappears (locked,
     exactly as you specified).
   - As **Shop B**, click "Mark Delivered" to complete the order.
9. Try the **language switcher** at the top right — English, Hindi, Telugu,
   Tamil.

---

## How the data is stored

All data (shops, products, orders) is saved in a single file called
**`db.json`** inside the project folder, created automatically the first time
you run the app. You can open it in any text editor to see exactly what's
stored. Deleting this file resets the app to empty (a fresh admin account will
be re-created automatically).

This is fine for learning, testing, and demos. For a real launch with many
users, this should be replaced with a proper database (PostgreSQL/MySQL) —
see "Where to go next."

---

## Project folder structure (what each part does)

```
shopkeeper-app/
├── server.js          ← All app logic: routes, rules, commission math
├── db.js              ← Database setup (reads/writes db.json)
├── i18n.js            ← All translated text (English/Hindi/Telugu/Tamil)
├── package.json       ← List of libraries the app needs
├── db.json            ← Auto-created — all your data lives here
├── views/              ← Every screen (EJS templates = HTML + dynamic data)
│   ├── login.ejs
│   ├── register.ejs
│   ├── dashboard.ejs
│   ├── products.ejs        (My Products)
│   ├── product-add.ejs
│   ├── browse.ejs
│   ├── cart.ejs
│   ├── orders.ejs
│   ├── admin.ejs
│   └── partials/header.ejs, footer.ejs   ← shared nav bar
└── public/
    ├── css/style.css   ← The black & gold styling — edit colours here
    └── uploads/         ← Product photos get saved here automatically
```

---

## Where each of YOUR original requirements lives in the code

| Your requirement | Where it's implemented |
|---|---|
| Shop name, license, Aadhaar, address, GPS | `views/register.ejs` form + `server.js` `/register` route |
| Admin verification before trading | `users[].status` field + `views/admin.ejs` + `/admin/verify` route |
| Product fields (name, qty, price, photo, mfg/exp date, description) | `views/product-add.ejs` + `/products/add` route |
| Auto-hide expired products | `isExpired()` function in `server.js`, used in `/browse` |
| Multi-shop cart, view/remove items | `/cart`, `/cart/add`, `/cart/remove` routes, `views/cart.ejs` |
| Minimum order ₹500 | `MIN_ORDER_VALUE` constant in `server.js`, checked in `/cart` and `/cart/checkout` |
| Cancel only before pickup | Order `status` field — cancel only allowed when `status === 'placed'` |
| No cancel after pickup | Status moves to `picked_up`, which removes the Cancel button/route |
| Commission split (seller / agent / platform) | `AGENT_SHARE` and `PLATFORM_SHARE` constants in `server.js` |
| Multi-language | `i18n.js` + language dropdown in `views/partials/header.ejs` |
| Black & gold theme | `public/css/style.css` |

---

## Where to go next (when you're ready to scale beyond this prototype)

This prototype proves the **logic** works exactly as you described. To turn
it into a real product:

1. **Replace `db.json` with a real database** (PostgreSQL recommended) —
   the structure (users, products, orders) maps directly to database tables.
2. **Add a real mobile app** — wrap this same backend logic with a Flutter or
   React Native app for Android/iOS, so shopkeepers can use it on phones
   without a browser.
3. **Add live GPS tracking** — connect the Delivery Agent's phone GPS to a map
   (Leaflet or Google Maps) that updates the buyer's order screen in real
   time.
4. **Add a payment gateway** (Razorpay/Cashfree) so checkout actually charges
   money and automatically pays out the seller, agent, and platform commission
   separately.
5. **Add real OTP login and document upload review** for KYC instead of the
   simplified version here.
6. **Deploy online** (so it's not just on your computer) using a host like
   Render, Railway, or a VPS — at that point shops anywhere in Vijayawada can
   access it via a real web address.

If you'd like, I can help you with any of these next steps one at a time —
for example, getting this app deployed online so others can access it from
their phones, or adding live GPS tracking next.
