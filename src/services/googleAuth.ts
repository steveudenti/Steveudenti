import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from './firebaseClient';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
];

function createManagerProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent',
  });
  return provider;
}

function createCleanerProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initGoogleAuth(
  onAuthState: (state: { user: User | null; hasToken: boolean }) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthState({ user, hasToken: true });
    } else if (user && !isSigningIn) {
      cachedAccessToken = null;
      onAuthState({ user, hasToken: false });
    } else if (!user) {
      cachedAccessToken = null;
      onAuthState({ user: null, hasToken: false });
    }
  });
}

export async function googleSignInManager(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, createManagerProvider());
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google sign-in completed, but no Workspace access token was returned.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignInCleaner(): Promise<{ user: User }> {
  isSigningIn = true;
  try {
    cachedAccessToken = null;
    const result = await signInWithPopup(auth, createCleanerProvider());
    return { user: result.user };
  } finally {
    isSigningIn = false;
  }
}

export const googleSignIn = googleSignInManager;

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export async function googleLogout(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}
