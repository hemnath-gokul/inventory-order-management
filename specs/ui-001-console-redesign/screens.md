# UI-001: screens and workflows

Every screen of today's application, and where it is in the new design. All of them are drawn in the [prototype](prototype.html): open it and press **All screens** in the yellow bar. There are no placeholders.

**Roles:** A administrator, E employee, D demo visitor (reads everything, changes nothing). The server decides, as today.

## Navigation

| Group | Entry | Address | Roles |
|---|---|---|---|
| | Dashboard | `/` | A E D |
| Sales | New order | `/orders/new` | A E, **D new** (basket only) |
| | Orders | `/orders`, `/orders/:id` | A D all, E own |
| | Customers | `/customers` | A E D |
| Inventory | Products and stock | Four tabs, below | A E D |
| Purchasing | Purchase orders | `/purchase-orders`, `/purchase-orders/:id`, `/purchase-orders/new` (A) | A E D |
| | Reorder suggestions | `/reorder-suggestions` | A E D |
| | Suppliers | `/suppliers` | A E D |
| Analytics | Reports | `/reports` | A D all, E low stock only |
| Administration | Users | `/users` | A D |

**Every address of today stays.** Links in e-mails, bookmarks and the browser history keep working.

| Tab | Address | |
|---|---|---|
| Products | `/products` | Price, supplier, active or not |
| Stock levels | `/inventory` | What is on the shelf, receive, adjust |
| Categories | `/categories` | Groups for the shelves and the reports |
| Movements | `/inventory/movements` | **New address.** Before, in, out, after for one product. Today a dialog |

So Stock levels, Categories and Movements are tabs and not entries of the side menu. One page with four tabs is what the owner asked for, and two ways to the same place would only make the menu longer. Search finds each tab by its name.

**Not in the menu, because it does not exist:** settings of the shop. **Profile and password** is in the menu of the person. The server can change a password already, but today no page offers it.

## Screens

| Screen | Actions | Server | Roles for changes |
|---|---|---|---|
| **Sign in** | Try the demo, sign in | `/api/auth/demo`, `/api/auth/login` | |
| Server is starting | Cancel, opens by itself | `/api/health`, as today | |
| Dashboard | Period, reorder, receive stock, open an entry | `/api/dashboard/summary`, reports, orders | |
| **New order** | Search, filter, basket, customer, discount, note, place | `/api/products`, `/api/customers`, `POST /api/orders` | A E |
| Order placed | Print, new order, open | | |
| Orders | Search, state, customer, dates, sort | `/api/orders` | |
| Order details | Complete, cancel, print | `/api/orders/{id}`, `/complete`, `/cancel` | A E own |
| Customers, details | Add, edit, remove, their orders | `/api/customers`, `/api/orders?customerId=` | A E, remove A |
| **Products**, details | Add, edit, switch off, stock history | `/api/products` | A |
| Stock levels | Receive, adjust, history | `/api/inventory`, `/receive`, `/adjust` | Receive A E, adjust A |
| Categories | Add, edit, remove | `/api/categories` | A |
| Movements | Product, kind, dates | `/api/inventory/{id}/movements` | |
| **Purchase orders**, details | Mark as ordered, receive a delivery, cancel | `/api/purchase-orders` | A, receive A E |
| New purchase order | Supplier, products, date, note | `POST /api/purchase-orders` | A |
| Reorder suggestions | Choose, create a purchase order | `/api/suppliers/{id}/reorder-suggestions` | A |
| Suppliers, details | Add, edit, remove, reorder | `/api/suppliers` | A |
| **Reports** | Sales, products and categories, low stock, stock value. CSV for sales and stock value | `/api/reports/...` | |
| Notifications | Open, reorder, mark as read | `/api/notifications` | A E |
| Users | Add, edit, new password, disable | `/api/users` | A |
| Search | Pages, products, orders, customers | The three lists | |
| Profile and password | Theme, change password, sign out | `/api/auth/change-password` | A E |

"Remove" switches off an entry that was used, as today. Nothing with a history is deleted.

## States

| State | Where in the prototype |
|---|---|
| Loading | List and dashboard |
| Empty | New shop with three first steps, empty list |
| No result | Lists and search |
| Success | Message after each change, order placed |
| Errors in a form | Product, stock adjustment, sign-in |
| Wrong password, too many tries | Sign-in, with the waiting time of 15 minutes |
| Session ended | Sign-in, returns to the page before |
| Access denied | Users as an employee |
| Server error | List, with a reference number |
| Server not answering, offline | Strip above the page, typed text stays |
| Server did not start | After three minutes, with **Try again** |
| Stock changed meanwhile | Adjustment and basket |
| Question before a change that cannot be taken back | Cancel an order, remove, disable a person |
| Unsaved changes | Every form |
| Switched off in the demo | Every changing button, with the reason |

## Workflows

| # | Workflow | Steps |
|---|---|---|
| W1 | Sell | New order, touch products, choose a customer (optional), **Place order**, print or go on |
| W2 | Sell on a phone | The same, with the bar at the bottom and the basket as a sheet |
| W3 | Not enough stock | The server refuses, each product shows its new limit, the typed numbers stay (BUG-006) |
| W4 | Close a waiting order | Dashboard, "2 pending orders", open, **Complete order** or cancel after a question |
| W5 | Shortage to purchase order | Dashboard, **Reorder**, check the quantities, **Create purchase order**, **Mark as ordered** |
| W6 | Receive a delivery | Purchase order, **Receive delivery**, count, save. A part may come later |
| W7 | Count the shelf | Stock levels, **Adjust**, the number on the shelf, a reason |
| W8 | Why is it 22? | Product, stock history: before, in, out, after for every sale and delivery |
| W9 | Look at the month | Reports, 30 days, compare, CSV |
| W10 | New employee | Users, **Add user** |
| W11 | Try the demo | One button, wait for the server, look around, fill a basket |
| W12 | Session ends | Sign in again, and be on the same page |

## The demo

| May | May not |
|---|---|
| Open every page and report, search and filter | Place an order |
| Fill a basket, change numbers, enter a discount, see tax and total | Change stock, products, customers, suppliers, people |
| Export CSV, as today | Mark notifications, change the password |

1. The **server** refuses every write of the demo, whatever the browser sends. This exists and stays, with its tests. The buttons are only help.
2. The basket is only in the memory of the page. It is not sent and not stored.
3. Signing out, signing in as someone else, and a session that ends clear the basket, the filters and all loaded data. Today the loaded data is cleared already.
4. Staff e-mails are masked, as today.
