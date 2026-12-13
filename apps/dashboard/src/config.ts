/** Where the API lives. Set VITE_API_URL to override (see .env.example). */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** Where the tracking script is hosted. Shown in the install snippet. */
export const WIDGET_URL: string =
  import.meta.env.VITE_WIDGET_URL ?? 'http://localhost:5174/engageflow.js';
