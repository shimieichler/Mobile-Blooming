/**
 * The web platform's address: the ONE place the app gets it from. Everyone signs in there with their work account.
 * This is the platform's development preview; put the published address here when it goes live. EXPO_PUBLIC_API_URL,
 * when the project's environment sets it, wins.
 */
const ADDRESS = 'https://d6b13dd6-228d-4a89-b5bf-1bb5a0eb9dc8-00-2kmbo1m5bgm5d.riker.replit.dev';

export const PLATFORM_URL = (process.env.EXPO_PUBLIC_API_URL || ADDRESS).replace(/\/+$/, '');
