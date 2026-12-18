# Auth0 Setup Instructions

To get this project working with Auth0, follow these steps:

## 1. Create an Auth0 Application

1. Go to the [Auth0 Dashboard](https://manage.auth0.com/).
2. Click on **Applications** > **Applications**.
3. Click **Create Application**.
4. Name your application (e.g., "React Auth0 Demo") and select **Single Page Web Applications**.
5. Click **Create**.

## 2. Configure Settings

In the **Settings** tab of your application, configure the following URLs:

- **Allowed Callback URLs**: `http://localhost:5173/callback`
- **Allowed Logout URLs**: `http://localhost:5173`
- **Allowed Web Origins**: `http://localhost:5173`

Scroll to the bottom and click **Save Changes**.

## 3. Set Environment Variables

1. Create a `.env` file in the root of the project.
2. Copy the content from `.env.example` to `.env`.
3. Fill in the values from your Auth0 Application Settings:
   - `VITE_AUTH0_DOMAIN`: Found under **Domain**.
   - `VITE_AUTH0_CLIENT_ID`: Found under **Client ID**.

## 4. Run the Project

```bash
npm install
npm run dev
```

The application will be running at `http://localhost:5173`.
## Troubleshooting

### 1. Port Mismatch (5173 vs 5174)
Vite uses port `5173` by default. If that port is busy, it might switch to `5174` or another port.
- **Check your browser's address bar.** If it says `localhost:5174`, you MUST update the **Allowed Callback URLs**, **Allowed Logout URLs**, and **Allowed Web Origins** in the Auth0 Dashboard to use `5174` instead of `5173`.

### 2. "Service Not Found" Error
If you see an error about "Service not found", it's likely related to the `VITE_AUTH0_AUDIENCE` variable.
- For a simple login demo, **leave the audience empty** in your `.env` file.
- If you are using an API, ensure the audience matches the **API Identifier** in the Auth0 Dashboard exactly (including `https://` and trailing slashes).

### 3. Stuck on "Redirecting..."
If the app gets stuck on the `/callback` page:
- Ensure your `onRedirectCallback` in `Auth0ProviderWithNavigate.tsx` is navigating to a valid route (like `/`) and not back to `/callback`.
- Check the browser console for any errors.

