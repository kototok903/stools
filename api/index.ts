import { app } from "../server/app.js";

/** Vercel entry. `vercel.json` sends every /api/* request here. */
export const GET = (request: Request) => app.fetch(request);
