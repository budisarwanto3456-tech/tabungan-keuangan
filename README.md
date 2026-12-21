# Finora
Personal finance dashboard using Next.js, TypeScript and Tailwind CSS. Run npm install, npm run dev. Static export: npm run build.

Demo and local workspaces are separate browser-local datasets. Do not use sensitive or bank credentials. No bank connections, external AI, OCR, or Supabase sync are enabled. Transfers are bookkeeping entries, goals are virtual allocations. Safe-to-spend is an estimate, not financial advice.

Supabase preparation: create a project, run supabase/schema.sql, configure Auth, set public URL and anon key (never service-role key in frontend), implement login and authenticated workspace sync with revision checks. Deploy after security review. GitHub CI workflow is included; push to a private repository of your choice.
