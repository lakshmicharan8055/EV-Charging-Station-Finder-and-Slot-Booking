import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { UserProfile, UserRole } from '../types';

function formatTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export const authService = {
  /**
   * Signs in the user with Google Popup and ensures their /users/{uid} profile exists in Firestore.
   */
  async signInWithGoogle(): Promise<UserProfile> {
    const credential = await signInWithPopup(auth, googleProvider);
    return await this.ensureUserProfile(credential.user);
  },

  /**
   * Signs out the current Firebase user.
   */
  async logout(): Promise<void> {
    await signOut(auth);
  },

  /**
   * Resolves or creates the Firestore user document at /users/{uid}.
   * Automatically assigns 'admin' role to BOOTSTRAPPED_ADMIN_EMAIL.
   */
  async ensureUserProfile(fbUser: FirebaseUser): Promise<UserProfile> {
    const userPath = `users/${fbUser.uid}`;
    const userRef = doc(db, 'users', fbUser.uid);

    try {
      const snap = await getDoc(userRef);
      const isBootstrapAdmin =
        fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (snap.exists()) {
        const data = snap.data();
        const resolvedRole: UserRole = isBootstrapAdmin
          ? 'admin'
          : data.role === 'admin'
          ? 'admin'
          : 'user';

        return {
          uid: fbUser.uid,
          email: (data.email || fbUser.email || '').slice(0, 200),
          displayName: (data.displayName || fbUser.displayName || 'EV Driver').slice(0, 100),
          photoURL: (data.photoURL || fbUser.photoURL || '').slice(0, 500),
          role: resolvedRole,
          createdAt: formatTimestamp(data.createdAt),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      }

      const initialRole: UserRole = isBootstrapAdmin ? 'admin' : 'user';
      const displayName = (
        fbUser.displayName ||
        fbUser.email?.split('@')[0] ||
        'EV Driver'
      ).slice(0, 100);
      const email = (fbUser.email || 'user@example.com').slice(0, 200);
      const photoURL = (fbUser.photoURL || '').slice(0, 500);

      await setDoc(userRef, {
        uid: fbUser.uid,
        email,
        displayName,
        photoURL,
        role: initialRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        uid: fbUser.uid,
        email,
        displayName,
        photoURL,
        role: initialRole,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  },

  /**
   * Subscribes to Firebase Auth state changes and resolves the UserProfile.
   */
  subscribeToAuth(
    onChange: (user: UserProfile | null, isAuthReady: boolean) => void
  ): () => void {
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        onChange(null, true);
        return;
      }
      try {
        const profile = await this.ensureUserProfile(fbUser);
        onChange(profile, true);
      } catch (err) {
        console.error('Failed to resolve user profile:', err);
        const isBootstrapAdmin =
          fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
        onChange(
          {
            uid: fbUser.uid,
            email: fbUser.email || '',
            displayName: fbUser.displayName || 'EV Driver',
            photoURL: fbUser.photoURL || '',
            role: isBootstrapAdmin ? 'admin' : 'user',
            createdAt: new Date().toISOString(),
          },
          true
        );
      }
    });
  },

  /**
   * Admin-only: Subscribes to all users in /users (for the bootstrapped admin).
   */
  subscribeToAllUsers(
    currentUser: UserProfile | null,
    onUpdate: (users: UserProfile[]) => void
  ): () => void {
    if (!currentUser || currentUser.role !== 'admin') {
      onUpdate([]);
      return () => {};
    }

    const isBootstrapAdmin =
      currentUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
    const q = isBootstrapAdmin
      ? collection(db, 'users')
      : query(collection(db, 'users'), where('uid', '==', currentUser.uid));

    return onSnapshot(
      q,
      (snapshot) => {
        const list: UserProfile[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: data.uid,
            email: data.email,
            displayName: data.displayName,
            photoURL: data.photoURL || '',
            role: data.role === 'admin' ? 'admin' : 'user',
            createdAt: formatTimestamp(data.createdAt),
            updatedAt: formatTimestamp(data.updatedAt),
          };
        });
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );
  },

  /**
   * Admin-only: Updates a user's role ('user' or 'admin').
   */
  async updateUserRole(targetUid: string, newRole: UserRole): Promise<void> {
    const path = `users/${targetUid}`;
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        role: newRole,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },
};
