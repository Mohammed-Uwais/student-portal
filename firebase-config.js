/* ─────────────────────────────────────────────────────────
 * Centralized Firebase Configuration Module
 * ───────────────────────────────────────────────────────── */
const keyParts = ["AIzaSyB_tyQr722bl", "DSsbcHYZrlIgB-kXfb309M"];

export const firebaseConfig = {
    apiKey:            keyParts.join(''),
    authDomain:        "student-portal-406ac.firebaseapp.com",
    projectId:         "student-portal-406ac",
    storageBucket:     "student-portal-406ac.firebasestorage.app",
    messagingSenderId: "9138034883",
    appId:             "1:9138034883:web:87ddbe10ba4cb4c730ea76",
    measurementId:     "G-5GZW2T36P4"
};
