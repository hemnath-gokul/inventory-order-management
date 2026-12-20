# Backlog

User stories for StockLedger. Format: *As a … I want … so that …*, with acceptance criteria.

## Sprint 2 (2026-12-20)

### US-201: One-click recruiter demo — Done

*As a recruiter, I want to open the live app without asking for a password, so that I can judge the project in a minute.*

- [x] A **Try the demo** button on the sign-in page signs in without typing anything.
- [x] The button shows only when the server has `DEMO_ENABLED=true`.
- [x] No demo password is committed or shipped in the frontend bundle.

### US-202: Demo account cannot change data — Done

*As the project owner, I want the demo account to be read-only, so that visitors cannot delete or edit the data the next visitor sees.*

- [x] The demo account sees everything an admin sees (dashboard profit, reports, all orders, users).
- [x] Every write request from the demo account gets `403 Forbidden` from the backend.
- [x] Write buttons are hidden in the UI, and a banner says the demo is read-only.
- [x] Real staff email addresses (users, "created by" fields) are masked for the demo account.

### US-203: README shows how to try the app — Done

*As a recruiter reading GitHub, I want the README to link the live app and show what I will see, so that I know it is worth clicking.*

- [x] Live link, steps for **Try the demo**, and screenshots.

## Next up

- **US-204:** Reset the demo data on a schedule so the dashboard always shows recent sales (sample orders age out of "today" and "this month").
- **US-205:** Show demo visitors a short guided tour of the main screens.
- **US-206:** Restore Railway auto-deploy by reconnecting the Railway GitHub app (owner action).
