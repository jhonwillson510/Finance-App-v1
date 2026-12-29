import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, GoogleAuthProvider,
  signInWithPopup, signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBml4e88NJYIsfE-OFCgAUzlzOrUcFNDNg",
  authDomain: "finglass-app-33dc0.firebaseapp.com",
  projectId: "finglass-app-33dc0",
  storageBucket: "finglass-app-33dc0.firebasestorage.app",
  messagingSenderId: "51455837226",
  appId: "1:51455837226:web:289ee57d1f5d44aee26f53"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const db = getFirestore(app);
export {
  onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, GoogleAuthProvider,
  signInWithPopup, signOut
};

export async function getCloudData(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data().appData ?? null : null;
}
export async function saveCloudData(uid, data) {
  await setDoc(doc(db, "users", uid), {
    appData: data,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}
