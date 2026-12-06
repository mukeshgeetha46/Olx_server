# QuickSell Task List

- [x] Prepare the Implementation Plan and Task List.
- [x] Obtain plan approval and approval to install `react-dom@18` and `mysql2` before Phase 1.

## Phase 1 · Scaffold and database

- [x] Create the React 18 and Vite client package and the Node.js 20+ and Express server package with the requested layouts.
- [x] Add the two placeholder-only `.env.example` files and keep real env files and uploaded content out of version control.
- [x] Add Sequelize configuration, migration tracking, migrations, model associations, and the admin and starter-category seed script.
- [x] Verify the client production build, Vite dev server on port 5174, server JavaScript syntax, generated MySQL DDL, model column mappings, and bcrypt hashing.
- [x] Apply and rerun migrations with the configured MariaDB 10.4 database. Verify the eight application tables, migration history, required ad indexes, and DB-backed Express startup.
- [ ] Verify DB-backed server startup, migrations, and seed reruns against a dedicated MySQL 8 database. Tracked in Phase 7.
- [x] Report results and exact test commands. Pause for Phase 2 confirmation.

## Phase 2 · Auth and profile

- [x] Implement register, login, logout, `/me`, password hashing, cookie authentication, blocked-account checks, and API error handling.
- [x] Implement name, phone, and avatar updates. Add the forms, `AuthContext`, `ProtectedRoute`, and `AdminRoute`.
- [x] Verify the client build and API integration, including session restoration, blocked accounts, profile updates, logout, rate limiting, and avatar upload and replacement with in-memory storage.
- [x] Verify browser sign-out and sign-in after the redirect fix, profile changes, and disk-backed avatar upload at 375px and 1440px during Phase 7.
- [x] Report results and exact test commands. Pause for Phase 3 confirmation.

## Phase 3 · Categories and ads

- [x] Add the category bar, home search, latest active ads, ad listing, and ad detail with gallery and seller information.
- [x] Implement keyword and category, price, and location filters, three sort orders, and 20-item pagination.
- [x] Add protected posting and editing with previews, Multer upload limits, owner checks, pending visibility, and ad deletion support.
- [x] Verify public visibility, search, filters, sorting, pagination, and mutation permissions against the configured MariaDB database. Exercise uploads, image response authorization, and cleanup with in-memory file storage.
- [x] Verify disk-backed uploads, pending visibility, public approval, gallery, and search and filters at 375px and 1440px during Phase 7.
- [x] Report results and exact test commands. Pause for Phase 4 confirmation.

## Phase 4 · Favorites, reports, and My Ads

- [x] Add the ad detail favorite toggle and report form, the Favorites page, and management actions in My Ads.
- [x] Verify favorite persistence, concurrent saves, account isolation, pending reports, and seller edit, delete, and mark-as-sold actions against the configured database. Build the client and check the running routes.
- [x] Report results and exact test commands. Pause for Phase 5 confirmation.

## Phase 5 · Real-time chat

- [x] Obtain approval to install `socket.io-client`.
- [x] Add Chat with seller, conversation listing, message history, and persisted Socket.IO delivery.
- [x] Verify live exchange and history after reconnect using two authenticated Socket.IO clients. Check message pagination, membership, rejected origins, blocked accounts, and one conversation per ad and buyer against the configured database.
- [x] Verify the two-user chat UI and persisted history across reloads at 375px and 1440px during Phase 7.
- [x] Report results and exact test commands. Pause for Phase 6 confirmation.

## Phase 6 · Administration

- [x] Add the dashboard totals and counts, ad moderation, searchable user management, category and subcategory CRUD, and report management.
- [x] Verify approval, rejection with a reason, deletion, blocking and unblocking, category constraints, and report resolution, dismissal, and ad removal against the configured database.
- [x] Verify 403 for a normal user across all 13 registered admin endpoints and methods.
- [x] In Chrome at 375px, verify regular-user admin denial, approve a pending ad as admin, and confirm it appears on the home page. At 1440px, verify that the four admin management pages render without horizontal overflow.
- [x] Report results and exact test commands. Pause for Phase 7 confirmation.

## Phase 7 · README and acceptance

- [x] Document prerequisites, environment setup, installation, migration, seed, startup, and the API in `server/README.md`.
- [x] Build the client and check migration reruns and seeded records against the configured MariaDB 10.4 database.
- [x] Restore the server `.env.example` to blank placeholders and verify both examples. The server example previously contained the development signing value.
- [ ] Rotate the active `JWT_SECRET` in `server/.env` and restart the backend. Rotation invalidates existing sessions.
- [ ] Run the fresh migration and seed acceptance check on MySQL 8. The available local server identifies as MariaDB 10.4.
- [x] At 375px and 1440px, verify registration, login, image posting, admin approval, home visibility, search and filters, favoriting, and a live two-user message exchange. Check relevant loading, empty, and error states.
- [x] Recheck `403` on all 13 admin endpoints and verify that the browser fixture records were cleaned up.
- [x] Report completed work, exact verification commands, and any checks that remain unverified. Pause for final confirmation.
