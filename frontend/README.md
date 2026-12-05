# CyberTrace Frontend (Person 2)

React + Vite + TypeScript + Tailwind CSS + Framer Motion + Recharts + React Flow + React Router + Axios.

## Run it

```
cd frontend
npm install
copy .env.example .env      (Windows)   |   cp .env.example .env   (Mac/Linux)
npm run dev
```

Open http://localhost:5173

Edit `.env` so `VITE_API_BASE_URL` is Person 1's backend address.
After changing `.env`, stop the dev server (Ctrl+C) and run `npm run dev` again.

## Check for TypeScript errors / build

```
npm run build
```

## Where things live

- `src/api/endpoints.ts` – every backend path (change here if Person 1's paths differ)
- `src/api/services.ts` – all API calls
- `src/types/index.ts` – response shapes
- `src/pages/` – one file per page
- `src/features/automata/` – TOC lab (DFA graph, simulation, regex, pipeline)
- `src/features/alerts/` – alert detail panel
- `docs/frontend-api-expectations.md` (repo root) – what Person 1 must provide

## Deploy

`vercel.json` makes page refresh work on Vercel. Set `VITE_API_BASE_URL` in the host's environment variables.
