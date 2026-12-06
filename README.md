# QuickSell

QuickSell is a classifieds marketplace with a React 18 and Vite client in `client/` and an Express, Sequelize, MySQL 8, and Socket.IO server in `server/`.

## Local setup

Use Node.js 20.12 or newer, npm, and a running MySQL 8 server. Create a dedicated database in a MySQL client and grant your application database user access to it.

```sql
CREATE DATABASE quicksell CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

From the project root, open a PowerShell terminal for the backend.

```powershell
Set-Location server
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Fill in `server/.env` before running the migration. Use `localhost` for `DB_HOST` when MySQL runs locally on its default port. Set `DB_NAME` to the database you created and fill in `DB_USER` and `DB_PASSWORD` with its credentials. Set `CLIENT_URL=http://localhost:5174`. Generate a unique random value for `JWT_SECRET` and keep it in the real `.env` file.

```powershell
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
```

Apply the migrations, seed the first admin account and starter categories, and start the API. Enter the desired admin credentials when prompted. The password is hidden while you type. Use at least eight characters and at most 72 UTF-8 bytes.

```powershell
npm.cmd run db:migrate
$env:ADMIN_EMAIL = Read-Host 'Admin email'
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Admin password' -AsSecureString)).Password
npm.cmd run db:seed
npm.cmd run dev
```

The migration command records applied migrations and skips them on a rerun. The seed can be rerun using the same admin email. It preserves the existing password and adds any missing starter categories.

From the project root, open a second terminal for the frontend.

```powershell
Set-Location client
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set `VITE_API_URL=http://localhost:3000/api` in `client/.env`, then run `npm.cmd run dev`. Open `http://localhost:5174`. The backend listens at `http://localhost:3000`. Use `localhost` consistently in both URLs for the browser session cookie. To create a production client build, run `npm.cmd run build` from `client/`.

Ads and profile photos are stored under `server/uploads/`. Each ad allows five JPG, PNG, or WebP images of up to 5 MB each. Profile avatars use the same formats and size limit.

## API summary

JSON responses use `{ success, data, message }`. Protected routes use the HttpOnly `quicksell_access` JWT cookie. Browser mutations and Socket.IO connections require the configured `CLIENT_URL` origin. Admin endpoints require an active admin account and return `403` to signed-in regular users.

| Area | Methods and paths | Behavior |
| --- | --- | --- |
| Authentication | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Register or sign in, clear the session, and read the current profile. |
| Profile | `PATCH /api/users/me` | Update `name` or `phone` with JSON, or submit a multipart request with an `avatar` file. |
| Browse | `GET /api/categories`, `GET /api/ads`, `GET /api/ads/:id`, `GET /api/ad-images/:id` | Browse categories and active ads. Only the seller and admins can open unpublished ads and their images. |
| Seller ads | `GET /api/ads/mine`, `POST /api/ads`, `PATCH /api/ads/:id`, `DELETE /api/ads/:id`, `PATCH /api/ads/:id/sold` | List your ads, post for review, edit, delete, or mark an active ad sold. Submit photos as repeated `images` form fields. On edit, `keepImageIds` is a JSON array of existing image IDs to retain. |
| Favorites and reporting | `GET /api/favorites`, `GET /api/ads/:id/favorite`, `PUT /api/ads/:id/favorite`, `DELETE /api/ads/:id/favorite`, `POST /api/ads/:id/reports` | Read or change your own favorites and submit a report with `reason`. |
| Chat | `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/:id/messages` | List your conversations, open one using `adId`, and fetch history. Pass `before` with the returned cursor for earlier messages. |
| Admin dashboard | `GET /api/admin/dashboard` | Return user and ad totals, ad counts by status, and pending report count. |
| Admin ads | `GET /api/admin/ads`, `PATCH /api/admin/ads/:id/moderation`, `DELETE /api/admin/ads/:id` | List pending ads by default, approve with `status: "active"`, or reject with `status: "rejected"` and a `reason`. Admins can delete any ad. |
| Admin users | `GET /api/admin/users`, `PATCH /api/admin/users/:id/block` | Search by name or email using `q`. Set `isBlocked` to `true` or `false`. |
| Admin categories | `GET /api/admin/categories`, `POST /api/admin/categories`, `PATCH /api/admin/categories/:id`, `DELETE /api/admin/categories/:id` | Manage categories and subcategories using `name` and `parentId`. A category with ads or children cannot be deleted. |
| Admin reports | `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`, `DELETE /api/admin/reports/:id/ad` | List reports, set a pending report to `resolved` or `dismissed`, or remove its ad. Removing an ad closes its pending reports and preserves the report history. |

The public ad listing accepts `q`, `categoryId`, `minPrice`, `maxPrice`, `location`, `page`, and `sort`. Sort values are `newest`, `price-asc`, and `price-desc`. Each page contains up to 20 ads.

Socket.IO uses the default `/socket.io` path. Send `chat:send` with `{ conversationId, body }` and wait for the acknowledgement. After saving the message, the server emits `chat:message` to the buyer and seller’s eligible sessions.

## Acceptance checks

1. Start both dev servers and register a seller and buyer in separate browser sessions. Sign out and sign back in to verify the session flow.
2. As the seller, post an ad with JPG, PNG, or WebP photos. Confirm the detail page shows **Pending review**.
3. Sign in as the seeded admin in a third browser session. Under **Admin → Ads**, approve the ad and check that it appears under **Latest ads** on the home page.
4. As the buyer, find the ad by keyword and category, price, and location filters. Save it and confirm it appears under **Favorites**.
5. Use **Chat with seller** to send a message. As the seller, open **Chats**, reply, and reload each session to verify history. Run the flow at both 375px and 1440px.
6. Open `/admin` with a regular account and confirm access is denied. An unauthenticated API request should return `401`.

```powershell
curl.exe -i http://localhost:3000/api/admin/dashboard
```

The [task list](TASK_LIST.md) records the checks completed in the local environment and any remaining acceptance items.
