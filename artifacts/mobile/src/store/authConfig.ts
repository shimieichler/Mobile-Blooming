/**
 * The web platform's sign-in, set in the project's environment:
 * EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: the platform's CLERK_PUBLISHABLE_KEY (a publishable key, never the secret one).
 * EXPO_PUBLIC_API_URL: the platform's address, for example https://platform.example.com
 * Without both, the app stays in demo sign-in.
 */
export const CLERK_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';
export const PLATFORM_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
export const REAL_SIGN_IN = !!CLERK_KEY && !!PLATFORM_URL;
