# Supabase clients

- `client.ts` creates the browser client with the public anon/publishable key.
- `server.ts` creates a cookie-aware server client for Server Components and server routes.
- Neither module uses the service-role key.
- RLS is mandatory; the public key is not a substitute for policies.
- Add middleware/session refresh when implementing authenticated merchant routes.
- Never use a browser-provided tenant ID as authorization. Resolve membership on the server and rely on RLS.
- Do not create public order inserts directly from the browser. Checkout must use a validated server-side transaction.
