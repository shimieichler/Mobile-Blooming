/**
 * The web platform's address, set in the project's environment: EXPO_PUBLIC_API_URL, for example https://platform.example.com
 * Without it, the app stays in demo sign-in.
 */
export const PLATFORM_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
export const REAL_SIGN_IN = !!PLATFORM_URL;
