# Finora
Next.js, TypeScript, Tailwind CSS. Run npm ci, npm run dev. Production: npm run build && npm start. Deploy this server-backed version to a Node.js host such as Vercel. The existing static ChatGPT Site is a separate demo deployment.

## Neon setup
1. Create a Neon PostgreSQL project. Run neon/001_finora.sql in its SQL editor.
2. Set DATABASE_URL to a Neon pooled SSL connection string, FINORA_INVITE_CODE to a randomly generated private registration code, and FINORA_APP_ORIGIN to your app origin in hosting secrets. Never expose these variables in NEXT_PUBLIC_* or GitHub.
3. Go to Pengaturan → Neon Cloud. Register with a unique email, strong password, and invite code. Start with an empty cloud workspace or manually copy local data, then save. Cloud save/load is manual and version-checked. Demo data is never automatically sent.
4. Verify using a separate test account that workspaces are isolated, login/logout works, and revision conflicts are rejected. Use HTTPS in production. Email accounts are identifiers only; email verification, password recovery, MFA, account lockout recovery, and production penetration testing remain follow-up work.

The API uses hashed sessions in HttpOnly cookies, scrypt password hashing, origin checks, per-account rate limits, parameterized SQL, per-user query scoping, and transactional revision checks. Module tables store validated JSONB records with relational ownership. Neon schema and API require deployment and live verification; no bank credentials or real money transfer is supported.

## Cloudflare Workers
This version uses OpenNext with request-scoped Neon WebSocket pools. On Cloudflare Workers, import the GitHub repo `budisarwanto3456-tech/tabungan-keuangan`, build with `npm run build:cloudflare`, deploy with `npx wrangler deploy`, and add the runtime secrets `DATABASE_URL` and `FINORA_INVITE_CODE` in Settings > Variables and Secrets. Set `FINORA_APP_ORIGIN` to the final HTTPS Worker URL. Never put credentials in the Git repo or build variables exposed to browser code. A Next.js static export is not the production deployment. Test auth, workspace save/load and CPU/connection limits before entering real financial data.
