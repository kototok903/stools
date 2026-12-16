import { createApp } from "../server/app.js";

const app = createApp({ ytDlp: false });

/** Vercel entry. `vercel.json` sends every /api/* request here. */
export const GET = (request: Request) => app.fetch(request);
