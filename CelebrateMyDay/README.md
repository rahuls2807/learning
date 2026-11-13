# CelebrateMyDay

CelebrateMyDay is a standalone marketplace for mandaps, party halls, catering,
decoration, music, photography, and event planning. It has a shared Expo/React
Native client for web, Android, and iOS, backed by one ASP.NET Core API and
database. Provider and client screens use the same API and data store.

## Run on Windows

Requirements: .NET 8 SDK, Node.js 24 LTS, and npm.

From this directory, launch the local app:

```powershell
.\launch-app.bat
```

The manager builds the API and web client, starts the app at
`http://127.0.0.1:5168`, and opens the site. On first run, it creates the local
SQLite database at `runtime-data\mandap.db` and seeds sample listings.

Build, start, restart, check, or stop the app directly:

```powershell
.\manage-app.ps1 -Action Build
.\manage-app.ps1 -Action Start
.\manage-app.ps1 -Action Restart
.\manage-app.ps1 -Action Status
.\manage-app.ps1 -Action Stop
```

Run `.\create-shortcuts.ps1` to install Desktop shortcuts for launch, build,
restart, status, and stop. The standalone health endpoints are
`/health` and `/health/ready`.

## Web and mobile development

The web app is exported into `wwwroot` and served by the API. To run the shared
client in Expo Go on a phone, start the API first, then open a second PowerShell
window:

```powershell
Set-Location .\client
npm ci
$env:EXPO_PUBLIC_API_URL = 'http://<PC-LAN-IP>:5168'
npx expo start --lan
```

Scan the displayed QR code with Expo Go. In development, the mobile app uses
the Metro host's LAN address for the API automatically; override it with
`EXPO_PUBLIC_API_URL` if needed. Keep the phone and computer on the same
network and allow inbound port 5168 through the local firewall if prompted.
For a browser on the same computer, the default API URL is
`http://127.0.0.1:5168`.

Internal test builds are configured in `client\eas.json`:

```powershell
Set-Location .\client
npx eas-cli build --profile preview --platform android
npx eas-cli build --profile preview --platform ios
```

EAS test builds require an Expo account and platform signing/device setup.
Set `EXPO_PUBLIC_API_URL` in the EAS build environment to an API address that
the test devices can reach; preview and production builds fail early if it is
missing. Use HTTPS for a remotely hosted API. No Android or iOS installable
build has been produced in this environment.

## Marketplace features

- Search and filter active services by city, category, subcategory, guest
  capacity, starting price, and verified status.
- Separate client and provider registration, sign-in, and dashboards.
- Providers can create, edit, publish, and pause listings with INR rates and
  guest capacity.
- Clients can save listings, submit booking requests, and cancel requests;
  providers can accept or decline them.
- Bearer-token authentication supports the shared web and native client;
  favorites, listings, accounts, and bookings are stored by the same API.

A booking request is not a paid or guaranteed reservation. Providers and
clients must agree on availability and final terms. This MVP does not include
payment processing, refunds, KYC/provider verification, availability holds, or
in-app messaging. Sample listings are illustrative, not real businesses or
verified reviews.

## Database and deployment

Local development uses SQLite. The API can be configured for PostgreSQL with
`Database:Provider=PostgreSql` and
`ConnectionStrings:CelebrateMyDayDatabase`. Production startup requires
`Authentication:JwtSigningSecret` to be set to a secret of at least 32 bytes;
keep it in a secret store, not source control. Configure
`Cors:AllowedOrigins` for any separately hosted client.

The web and mobile clients share data only when configured to use the same
deployed API. Azure resources have not been provisioned. Before a public
deployment, add a database migration strategy and backups, configure HTTPS,
and finalize provider verification, payments, privacy, and cancellation
policies.
