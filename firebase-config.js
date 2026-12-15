const firebaseConfig = {
  apiKey: "AIzaSyC3Lb1vo5-Ds2jXiPeQcl6EgY8oVuWp7cg",
  authDomain: "pantalk-308da.firebaseapp.com",
  databaseURL: "https://pantalk-308da-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "pantalk-308da",
  storageBucket: "pantalk-308da.firebasestorage.app",
  messagingSenderId: "896153022044",
  appId: "1:896153022044:web:2ec15ca0a073bc82858099",
  measurementId: "G-N76W3P4YPN"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

// Data Global Pengguna Aktif
let userProfile = {
  uid: "",
  name: "",
  coins: 0,
  diamonds: 0
};
