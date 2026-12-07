// Firebase Modular SDK v13.4.0 (CDN ES Modules — compatible with static hosting & server.js)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp,
  increment
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// Firebase Web App config for project: sves-canoe-cuisine-app (Canoe and Cuisine)
export const firebaseConfig = {
  apiKey: 'AIzaSyCcTy0cYamhqJn5U2J8Agw5wegF9B-Y2QU',
  authDomain: 'sves-canoe-cuisine-app.firebaseapp.com',
  projectId: 'sves-canoe-cuisine-app',
  storageBucket: 'sves-canoe-cuisine-app.firebasestorage.app',
  messagingSenderId: '297709609165',
  appId: '1:297709609165:web:a8ae96153ecb96d8d88984'
};

export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    firebaseConfig.apiKey !== 'YOUR_API_KEY' &&
    Boolean(firebaseConfig.projectId) &&
    firebaseConfig.projectId !== 'YOUR_PROJECT_ID'
  );
}

const app = isFirebaseConfigured() ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;

export {
  app,
  auth,
  db,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp,
  increment
};
