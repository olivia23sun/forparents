// Firebase 設定與共用操作（index／admin／import 共用）
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import * as fs from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

export { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
export { collection, doc, query, where, orderBy, limit, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyDgTkS5Dl5rVUFrBEOfzHI8TbTIBpD5Qpk",
  authDomain: "tainan-parent-guide.firebaseapp.com",
  projectId: "tainan-parent-guide",
  storageBucket: "tainan-parent-guide.firebasestorage.app",
  messagingSenderId: "275390459577",
  appId: "1:275390459577:web:f9479978551f246a373568",
  measurementId: "G-QJKX09DMRM"
});

export const auth = getAuth(app);
export const db = fs.getFirestore(app);

// 僅用於決定顯示哪些介面，真正的權限由 Firestore Rules 把關
export const ADMIN_UID = 'HAvOodPyFRQKo2Ip6ErhTkBe98G2';
export const COLS = { restaurant:'restaurants', park:'parks', attraction:'attractions' };
export const TAG_COLS = { restaurant:'tags_restaurant', park:'tags_park', attraction:'tags_attraction' };

// ── Google 登入 ──
function reportLoginError(e) {
  console.error('Google 登入失敗：', e);
  alert('登入失敗：' + (e.code || e.message));
}

/** 彈窗被瀏覽器擋下時改用 redirect；使用者自己關閉視窗不算錯誤 */
export async function login() {
  const provider = new GoogleAuthProvider();
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    if (e.code !== 'auth/popup-blocked') { reportLoginError(e); return; }
    await signInWithRedirect(auth, provider).catch(reportLoginError);
  }
}
getRedirectResult(auth).catch(reportLoginError);

// 離線時 getDocs 會回傳空結果而不報錯，因此一律向伺服器讀取
export const getDocs = fs.getDocsFromServer;

// 離線時寫入會一直等待，改為直接回報錯誤
const online = write => async (...args) => {
  if (!navigator.onLine) throw new Error('目前沒有網路連線');
  return write(...args);
};
export const addDoc = online(fs.addDoc);
export const setDoc = online(fs.setDoc);
export const updateDoc = online(fs.updateDoc);
export const deleteDoc = online(fs.deleteDoc);
export function writeBatch(...args) {
  const batch = fs.writeBatch(...args);
  return { delete: ref => batch.delete(ref), commit: online(() => batch.commit()) };
}
