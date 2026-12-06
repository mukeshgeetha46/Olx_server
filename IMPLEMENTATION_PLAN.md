# QuickSell Implementation Plan

QuickSell will use `E:\OLX\client` for the React application and `E:\OLX\server` for the Express API, database code, and local uploads. The existing `my-react-app` directory will stay outside the QuickSell build. Work begins after approval of this plan and the task list. Each phase ends with a completed-work summary, exact test commands, verification results, and a pause for confirmation.

## Architecture

- **Client** — React 18 with Vite, JavaScript, React Router v6, Axios, Tailwind CSS, and React Hook Form. Use `src/api`, `src/components`, `src/pages`, `src/pages/admin`, `src/context`, `src/hooks`, and `src/routes`. `AuthContext`, `ProtectedRoute`, and `AdminRoute` handle session state and navigation. Views include loading and empty states, error toasts, and layouts that work at 375px and 1440px.
- **Server** — Node.js 20+, Express, MySQL 8, Sequelize migrations, JWT, bcrypt, Multer, Zod, Socket.IO, Helmet, CORS, and express-rate-limit. Use `src/config`, `src/models`, `src/migrations`, `src/controllers`, `src/routes`, `src/middleware`, `src/validators`, `src/sockets`, and `src/utils`. A centralized error handler returns the same `{ success, data, message }` JSON shape as successful API responses.
- **Data** — Migrations create users, categories, ads, ad images, favorites, conversations, messages, and reports with foreign keys. Ads have indexes on `category_id`, `status`, and `price`, and a FULLTEXT index on `(title, description)`. Composite unique keys prevent multiple favorites by the same user for one ad and duplicate conversations for the same ad and buyer. The migration runner records applied migrations. The starter seed can be rerun without duplicating its records or resetting the admin password.
- **Authorization** — Set the JWT access token in an HttpOnly cookie and use an explicit allowed frontend origin for credentialed requests. Check the origin on cookie-authenticated mutations and socket handshakes. Load the current account to enforce blocked status and role. Check ad ownership for seller mutations and conversation membership for all chat reads and writes. The server applies the admin guard to the entire `/api/admin` router before individual handlers.
- **Uploads** — Store files under `server/uploads`. For ads, enforce five images total, 5 MB per image, and JPEG, PNG, or WebP content. Apply format and size checks to the single profile avatar too. Keep image metadata and file cleanup consistent when uploads fail, images are replaced, or ads are deleted. Use generated filenames and serve pending ad images only to the owner or an admin.

## Phases and acceptance checks

| Phase | Implementation | Acceptance check |
| --- | --- | --- |
| 1. Scaffold and database | Create both package manifests and directory layouts, build the minimal app entry points, configure MySQL, write migrations and model associations, and add the starter category and admin seed. | Build the client and start both dev processes. Apply migrations to a dedicated local MySQL 8 database, run the seed twice, and confirm the constraints, indexes, seed records, and migration history. |
| 2. Auth and profile | Implement registration, login, logout, `/me`, account blocking checks, profile editing and avatar upload. Add auth context, protected navigation, and account forms. | Register and log in, verify the HttpOnly cookie and session restoration, edit the profile, check logout, and confirm a blocked account cannot authenticate. |
| 3. Categories and ads | Deliver the home page, search and listing controls, ad detail with gallery and seller info, and protected ad creation and editing with image previews. Validate uploads and implement status and owner checks. | Post with images, verify pending visibility, check owner versus non-owner mutations, and test keyword search, category, price, location, sort order, and 20-item pages with active fixtures. |
| 4. Favorites, reports, and My Ads | Add the favorite toggle, Favorites page, reporting form, and My Ads with edit, delete, and mark-as-sold actions. | Verify favorites persist per account, reports start pending, and owner actions update the ad and public visibility. |
| 5. Real-time chat | Add one conversation per ad and buyer, a conversation list, persisted history, and Socket.IO delivery between buyer and seller. | Use two isolated browser sessions to send and receive messages live, reload to confirm history, and check that unrelated or blocked accounts cannot access the conversation. |
| 6. Admin | Build the dashboard, pending ad queue with approval and rejection reasons, ad deletion, searchable user list with block/unblock, category and subcategory management, and report resolution, dismissal, and ad removal. | Exercise every admin operation and verify that a signed-in normal user receives 403 for every registered admin method and route. Approve a posted ad and confirm it appears on the home page. |
| 7. README and final verification | Add setup commands, environment setup, migration and seed instructions, and an API summary in `server/README.md`. | Run the documented setup against local MySQL and run the end-to-end browser flow at both requested widths. Report any check that could not run. |

## Proposed behavior where the request leaves a choice

- Public listings and details show active ads. Sellers can see their own ads in every state. Editing an active or rejected ad returns it to pending for review. Marking an active ad sold removes it from the public listing.
- A parent-category filter includes its direct subcategories. Prevent deletion of a category with ads or child categories, and validate parent assignments on edit.
- Removing a reported ad also closes its pending reports. Keep the reports available to admins with their original ad title and a nullable ad reference once the ad has been deleted.
- Seed credentials come from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the process environment. The two `.env.example` files contain only the requested placeholder names. The README covers supplying the seed variables separately.

## Approvals and verification prerequisites

- Phase 1 needs approval for the direct dependencies `react-dom@18` for browser rendering and `mysql2` for Sequelize's MySQL connection. Phase 5 needs `socket.io-client` for browser chat. The planned migration runner uses Sequelize's QueryInterface and a migration history table.
- The user supplies real `.env` files and a local MySQL 8 database for integration checks. Use a database dedicated to QuickSell so migrations and test data stay within the new schema.
- Final browser acceptance requires a browser agent that can reach the local client and API. No browser-agent tool is currently exposed in this session. Check again before browser verification and request approval if additional tooling is required.
- Ask before deleting workspace files, installing unlisted packages, running commands outside `E:\OLX`, or dropping or altering existing tables outside new migrations. Stop and report if the same error persists after three fix attempts.
