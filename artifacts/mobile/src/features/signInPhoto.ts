import { Image as ExpoImage } from 'expo-image';
import { Image, Platform } from 'react-native';

/** The photo behind the sign-in form. */
export const SIGN_IN_PHOTO = require('@/assets/images/signin.webp') as number;

/** A tiny blurred copy of the photo, shown until the photo is ready. Make it again if the photo changes. */
export const SIGN_IN_PHOTO_BLUR = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEBLAEsAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAoABgDASIAAhEBAxEB/8QAGgAAAgMBAQAAAAAAAAAAAAAAAAQCAwUGAf/EACQQAAICAgEDBAMAAAAAAAAAAAECAAMEERIFISITMUFRQmHR/8QAGAEBAAMBAAAAAAAAAAAAAAAAAgABAwT/xAAcEQADAQACAwAAAAAAAAAAAAAAARECITESE1H/2gAMAwEAAhEDEQA/AF68RiNle0tGJr4jNXUMTsrllY/BEdRMfJXwtr39ctGaeydmqyn0c/k1qp4OPA++oTUyunU+o1aWBrNAshbsB9whe6RYhz1DE0M1x5XE8gQO0nRa1y22XkVtWPBVO+Rka7a0qAZ13x7EGeUZ2O91daVgryb1Tv3/AJOd6fMLSTnJbj9TspsbI9MoCCpBHIkQiVmXjurrXtNfj8wiWvqDZwmKYmOcwgIhH7B0BNirpWPjIbbrm8RvS9oQk8UFJCuRlY17qBQiDeiwG2hCEEoaf//Z';

/** Gets the photo while the app is starting, so it is there when the sign-in page opens. */
export function loadSignInPhoto() {
  if (Platform.OS === 'web') return;
  const uri = Image.resolveAssetSource(SIGN_IN_PHOTO)?.uri;
  // Not having it early is no problem: the page loads it itself.
  if (uri) ExpoImage.prefetch(uri).catch(() => {});
}
