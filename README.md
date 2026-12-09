# React + Vite

## HRMS setup

Use Node 24 LTS. On a fresh checkout, run `npm ci`. Run `npm run dev` for Vite on port 5173, `npm run lint` for ESLint, and `npm run build` for production assets in `dist/`.

The Express API runs separately on port 5000. See `.env.example` for the API base URL planned for portal integration. Treat all `VITE_*` values as public.

Set the Supabase URL and publishable key in `.env.local`. Configure `/auth/callback` as an allowed Supabase redirect on the frontend origin when using invitation or recovery links. The portal restores the session after a reload in the same browser tab and renews its Supabase tokens as needed. Signing out clears the tab’s saved session.

## Styling

Use Tailwind CSS for new and updated portal screens. Vite compiles Tailwind through `@tailwindcss/vite`. Shared form and layout styles and portal color tokens live in `src/portal.css`. Use utilities in JSX for screen-specific styling.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
