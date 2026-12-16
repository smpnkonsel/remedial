// Koneksi Firebase (Firestore).
// Dibuat sebagai adapter kecil supaya app.js tetap sederhana.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc,
  onSnapshot, writeBatch, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB9kC1MVlRbwAMe8Xl4le9VHbNqShehYOs",
  authDomain: "apk-penilaian-264fd.firebaseapp.com",
  projectId: "apk-penilaian-264fd",
  storageBucket: "apk-penilaian-264fd.firebasestorage.app",
  messagingSenderId: "534943971614",
  appId: "1:534943971614:web:965526511ebc79b59af10f",
  measurementId: "G-D42Z9Q9S0K"
};

const app = initializeApp(firebaseConfig);
const fs = getFirestore(app);
getAnalytics(app);

// Samakan bentuk hasil query: { docs: [{ id, data() }] }
const bungkus = snap => ({
  docs: snap.docs.map(d => ({ id: d.id, data: () => d.data() }))
});

export const db = {
  collection: nama => {
    const ref = collection(fs, nama);
    return {
      onSnapshot: (next, err) => onSnapshot(ref, snap => next(bungkus(snap)), err),
      get: async () => bungkus(await getDocs(ref))
    };
  },

  // path berbentuk "koleksi/id"
  doc: path => {
    const ref = doc(fs, path);
    return {
      get: () => getDoc(ref), // baca 1 dokumen saja (1 read)
      set: (data, opt = {}) => setDoc(ref, data, opt),
      delete: () => deleteDoc(ref)
    };
  },

  batch: () => {
    const b = writeBatch(fs);
    return {
      set: (path, data, opt = {}) => { b.set(doc(fs, path), data, opt); },
      commit: () => b.commit()
    };
  }
};

export const stamp = () => serverTimestamp();
