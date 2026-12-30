# Taskflow — Internship Assessment

A responsive Kanban task manager built with React, TypeScript, Supabase, and dnd-kit.

## Features
- Four workflow columns: To Do, In Progress, In Review, Done.
- Drag-and-drop status changes with optimistic UI and rollback on failure.
- Supabase anonymous authentication; a guest session is created on first visit.
- User-scoped task data protected by PostgreSQL Row Level Security.
- Create, edit, and delete tasks with description, priority, and due date.
- Search, priority filtering, due-date indicators, and board statistics.
- Responsive layout, loading/error states, and empty states.

## Run locally
1. Install Node.js 20+.
2. Create a Supabase project.
3. In Supabase **Authentication → Providers**, enable **Anonymous Sign-Ins**.
4. Open **SQL Editor** in Supabase and run the complete `supabase/schema.sql`.
5. Copy `.env.example` to `.env.local` and fill in:
   - `VITE_SUPABASE_URL`: Project URL from Supabase → Settings → API.
   - `VITE_SUPABASE_ANON_KEY`: publishable/anon key from Supabase → Settings → API.
6. Install and run:
   ```bash
   npm install
   npm run dev
   ```
7. Create a production build with `npm run build`.

## Deploy (Vercel)
1. Push this repository to GitHub.
2. Import the repository into Vercel.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel project environment variables.
4. Deploy. Vite's default build command is `npm run build`, output directory `dist`.

## Security notes
- The frontend uses only the Supabase publishable/anon key.
- Never place the service-role key in a browser app or commit secrets.
- RLS is enabled and all four operations are constrained by `auth.uid() = user_id`.
- Anonymous users are still authenticated Supabase users. Their tasks are isolated by their auth UUID.
- For production, consider account linking/identity recovery so guest work can survive browser data clearing.

## Design decisions
Taskflow uses a soft neutral workspace canvas, deep ink typography, violet accents, and restrained status colors. Task cards prioritize scannability: title, description preview, due date, and priority are visually distinct. The sidebar provides navigation and workspace context while the main board remains the focus.

## Advanced features included
- Search by task title/description.
- Priority filter.
- Due-date urgency labels (overdue / due soon).
- Summary metrics and completion progress.
- Edit/delete task modal.

## Tradeoffs / next improvements
- Anonymous sessions are device/browser-specific; account conversion and team collaboration would be next.
- Realtime subscriptions are not enabled; the board refreshes after each mutation and uses optimistic status updates. Supabase Realtime could be added for multi-tab/multi-user synchronization.
- Assignees, comments, labels, and activity history are not included in this version.
- Add automated tests, accessibility audits, and pagination for larger workspaces.
