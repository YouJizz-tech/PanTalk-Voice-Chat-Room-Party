// Inisialisasi Firebase
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();
const db = firebase.database();

// Kamus Multi-Bahasa (Semua Server)
const I18N = {
  id: {
    dir: "ltr",
    subtitle: "Ruang Obrolan Suara & Pesta",
    google: "Lanjutkan dengan Google",
    fb: "Lanjutkan dengan Facebook",
    or: "ATAU",
    phone: "Masuk dengan Nomor Telepon",
    chooseGoogle: "Pilih Akun Google",
    addGoogle: "Gunakan Akun Google Lain",
    sendOtp: "Kirim Kode OTP",
    verifyOtp: "Verifikasi & Masuk",
    backLogin: "← Kembali ke Pilihan Login",
    terms: "Saya menyetujui Ketentuan Layanan & Kebijakan Privasi",
    setupProfile: "Lengkapi Profil Anda",
    changePhoto: "Ganti Foto Profil",
    nicknameLbl: "Nama Panggilan",
    genderLbl: "Jenis Kelamin",
    dobLbl: "Tanggal Lahir",
    saveProfile: "Masuk ke PanTalk",
    welcome: "Selamat datang di ruang obrolan suara!",
    months: [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ]
  },
  en: {
    dir: "ltr",
    subtitle: "Voice Chat Rooms & Party",
    google: "Continue with Google",
    fb: "Continue with Facebook",
    or: "OR",
    phone: "Sign in with Phone Number",
    chooseGoogle: "Choose a Google Account",
    addGoogle: "Use Another Google Account",
    sendOtp: "Send OTP Code",
    verifyOtp: "Verify & Sign In",
    backLogin: "← Back to Login Options",
    terms: "I agree to the Terms of Service & Privacy Policy",
    setupProfile: "Complete Your Profile",
    changePhoto: "Change Profile Photo",
    nicknameLbl: "Nickname",
    genderLbl: "Gender",
    dobLbl: "Date of Birth",
    saveProfile: "Enter PanTalk",
    welcome: "Welcome to the voice chat party!",
    months: [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ]
  },
  ar: {
    dir: "rtl",
    subtitle: "غرف الدردشة الصوتية والحفلات",
    google: "المتابعة باستخدام Google",
    fb: "المتابعة باستخدام Facebook",
    or: "أو",
    phone: "تسجيل الدخول برقم الهاتف",
    chooseGoogle: "اختر حساب Google",
    addGoogle: "استخدام حساب Google آخر",
    sendOtp: "إرسال رمز التحقق",
    verifyOtp: "تأكيد والدخول",
    backLogin: "→ العودة إلى خيارات الدخول",
    terms: "أوافق على شروط الخدمة وسياسة الخصوصية",
    setupProfile: "أكمل ملفك الشخصي",
    changePhoto: "تغيير الصورة الشخصية",
    nicknameLbl: "الاسم المستعار",
    genderLbl: "الجنس",
    dobLbl: "تاريخ الميلاد",
    saveProfile: "الدخول إلى PanTalk",
    welcome: "مرحباً بك في غرف الدردشة الصوتية!",
    months: [
      "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
      "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
    ]
  }
};

let currentLang = "id";
let selectedGender = "male";
let selectedAvatarData = "assets/logo-pantalk.jpg";
let confirmationResult = null;
let recaptchaVerifier = null;

// State Pemilih Tanggal Lahir 3 Kolom
let dobState = {
  day: 1,
  month: 0, // 0 = Januari
  year: 2000
};

// Terapkan Bahasa ke UI
function applyLanguage(lang) {
  currentLang = I18N[lang] ? lang : "en";
  const t = I18N[currentLang];
  document.documentElement.lang = currentLang;
  document.documentElement.dir = t.dir;

  document.querySelectorAll(".srv-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lang === currentLang);
  });

  document.getElementById("app-subtitle").textContent = t.subtitle;
  document.getElementById("txt-google-login").textContent = t.google;
  document.getElementById("txt-fb-login").textContent = t.fb;
  document.getElementById("txt-or").textContent = t.or;
  document.getElementById("txt-phone-login").textContent = t.phone;
  document.getElementById("txt-choose-google").textContent = t.chooseGoogle;
  document.getElementById("txt-add-google").textContent = t.addGoogle;
  document.getElementById("btn-send-otp").textContent = t.sendOtp;
  document.getElementById("btn-verify-otp").textContent = t.verifyOtp;
  document.getElementById("btn-back-login").textContent = t.backLogin;
  document.getElementById("txt-terms").textContent = t.terms;
  document.getElementById("txt-setup-profile").textContent = t.setupProfile;
  document.getElementById("txt-change-photo").textContent = t.changePhoto;
  document.getElementById("txt-nickname-lbl").textContent = t.nicknameLbl;
  document.getElementById("txt-gender-lbl").textContent = t.genderLbl;
  document.getElementById("txt-dob-lbl").textContent = t.dobLbl;
  document.getElementById("btn-save-profile").textContent = t.saveProfile;
  document.getElementById("lobby-welcome-msg").textContent = t.welcome;

  renderDobWheels();
}

// Deteksi IP Otomatis
async function detectRegionByIP() {
  try {
    const res = await fetch("https://ipapi.co/json/");
    const data = await res.json();
    const cc = (data.country_code || "").toUpperCase();
    const arabCountries = ["SA", "AE", "EG", "KW", "QA", "BH", "OM", "JO", "IQ", "LB", "MA", "DZ", "TN"];

    if (cc === "ID") {
      applyLanguage("id");
      document.getElementById("country-code").value = "+62";
    } else if (arabCountries.includes(cc)) {
      applyLanguage("ar");
      document.getElementById("country-code").value = "+966";
    } else {
      applyLanguage("en");
      if (cc === "HK") document.getElementById("country-code").value = "+852";
    }
  } catch (e) {
    applyLanguage("id");
  }
}

// ==========================================
// PEMILIH TANGGAL LAHIR 3 KOLOM (SCROLL WHEEL)
// ==========================================
function getDaysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function updateDobPreview() {
  const monthName = I18N[currentLang].months[dobState.month];
  document.getElementById("dob-preview-text").textContent =
    `${dobState.day} ${monthName} ${dobState.year}`;
}

function buildWheelColumn(colEl, items, currentValue, onSelect) {
  colEl.innerHTML = "";
  items.forEach((item, idx) => {
    const div = document.createElement("div");
    div.className = "wheel-item" + (item.value === currentValue ? " selected" : "");
    div.textContent = item.label;
    div.dataset.value = item.value;
    div.addEventListener("click", () => {
      colEl.scrollTo({ top: idx * 40, behavior: "smooth" });
    });
    colEl.appendChild(div);
  });

  const targetIdx = Math.max(0, items.findIndex((i) => i.value === currentValue));
  colEl.scrollTop = targetIdx * 40;

  let scrollTimer = null;
  colEl.onscroll = () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const index = Math.round(colEl.scrollTop / 40);
      const clampedIdx = Math.max(0, Math.min(items.length - 1, index));
      colEl.scrollTo({ top: clampedIdx * 40, behavior: "smooth" });

      colEl.querySelectorAll(".wheel-item").forEach((el, i) => {
        el.classList.toggle("selected", i === clampedIdx);
      });
      onSelect(items[clampedIdx].value);
    }, 80);
  };
}

function renderDobWheels() {
  const dayCol = document.getElementById("wheel-day");
  const monthCol = document.getElementById("wheel-month");
  const yearCol = document.getElementById("wheel-year");

  const maxDays = getDaysInMonth(dobState.year, dobState.month);
  if (dobState.day > maxDays) dobState.day = maxDays;

  const days = Array.from({ length: maxDays }, (_, i) => ({
    value: i + 1,
    label: String(i + 1)
  }));

  const months = I18N[currentLang].months.map((name, idx) => ({
    value: idx,
    label: name
  }));

  const years = [];
  for (let y = 1950; y <= 2026; y++) {
    years.push({ value: y, label: String(y) });
  }

  buildWheelColumn(dayCol, days, dobState.day, (val) => {
    dobState.day = val;
    updateDobPreview();
  });

  buildWheelColumn(monthCol, months, dobState.month, (val) => {
    dobState.month = val;
    renderDobWheels(); // Perbarui jumlah hari (misal 30/31/28)
  });

  buildWheelColumn(yearCol, years, dobState.year, (val) => {
    dobState.year = val;
    renderDobWheels();
  });

  updateDobPreview();
}

// ==========================================
// IN-APP GOOGLE ACCOUNT PICKER
// ==========================================
function getSavedGoogleAccounts() {
  try {
    return JSON.parse(localStorage.getItem("pantalk_google_accounts") || "[]");
  } catch {
    return [];
  }
}

function saveGoogleAccountHistory(user) {
  if (!user || !user.email) return;
  const list = getSavedGoogleAccounts().filter((a) => a.email !== user.email);
  list.unshift({
    name: user.displayName || "Google User",
    email: user.email,
    photo: user.photoURL || "assets/logo-pantalk.jpg"
  });
  localStorage.setItem("pantalk_google_accounts", JSON.stringify(list.slice(0, 4)));
}

function triggerGoogleSignIn(loginHintEmail = null) {
  if (!document.getElementById("agree-terms").checked) {
    alert("Harap setujui Ketentuan Layanan terlebih dahulu.");
    return;
  }
  const provider = new firebase.auth.GoogleAuthProvider();
  const params = { prompt: "select_account" };
  if (loginHintEmail) params.login_hint = loginHintEmail;
  provider.setCustomParameters(params);

  auth.signInWithPopup(provider)
    .then((res) => saveGoogleAccountHistory(res.user))
    .catch((err) => {
      if (err.code === "auth/popup-blocked") {
        auth.signInWithRedirect(provider);
      } else {
        alert("Google Login Error: " + err.message);
      }
    });
}

document.getElementById("btn-google-open").addEventListener("click", () => {
  const saved = getSavedGoogleAccounts();
  if (saved.length === 0) {
    triggerGoogleSignIn();
    return;
  }
  const listEl = document.getElementById("saved-google-accounts");
  listEl.innerHTML = "";
  saved.forEach((acc) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "saved-acc-item";
    btn.innerHTML = `
      <img src="${acc.photo}" alt="Avatar" />
      <div class="saved-acc-info">
        <div class="saved-acc-name">${acc.name}</div>
        <div class="saved-acc-email">${acc.email}</div>
      </div>
    `;
    btn.onclick = () => triggerGoogleSignIn(acc.email);
    listEl.appendChild(btn);
  });

  document.getElementById("login-methods-box").classList.add("hidden");
  document.getElementById("inapp-google-picker").classList.remove("hidden");
});

document.getElementById("btn-close-google-picker").addEventListener("click", () => {
  document.getElementById("inapp-google-picker").classList.add("hidden");
  document.getElementById("login-methods-box").classList.remove("hidden");
});

document.getElementById("btn-google-new-account").addEventListener("click", () => {
  triggerGoogleSignIn();
});

// ==========================================
// FACEBOOK LOGIN (POPUP + FALLBACK REDIRECT TANPA LOOP REFRESH)
// ==========================================
document.getElementById("btn-facebook-login").addEventListener("click", () => {
  if (!document.getElementById("agree-terms").checked) {
    alert("Harap setujui Ketentuan Layanan terlebih dahulu.");
    return;
  }
  const provider = new firebase.auth.FacebookAuthProvider();
  provider.addScope("public_profile");
  provider.addScope("email");

  auth.signInWithPopup(provider).catch((err) => {
    if (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment") {
      auth.signInWithRedirect(provider);
    } else if (err.code === "auth/account-exists-with-different-credential") {
      alert("Email Facebook ini sudah terdaftar menggunakan metode login lain (Google/HP).");
    } else {
      alert("Facebook Login Error (" + err.code + "): " + err.message);
    }
  });
});

// Tangkap hasil redirect Facebook jika memakai fallback redirect
auth.getRedirectResult().catch((err) => {
  if (err && err.code) {
    console.error("Redirect Error:", err);
    alert("Gagal menyelesaikan redirect Facebook: " + err.message);
  }
});

// ==========================================
// LOGIN TELEPON & OTP (DENGAN PENANGANAN FORMAT NOMOR TES FIREBASE)
// ==========================================
document.getElementById("btn-show-phone").addEventListener("click", () => {
  document.getElementById("login-methods-box").classList.add("hidden");
  document.getElementById("phone-login-box").classList.remove("hidden");

  if (!recaptchaVerifier) {
    recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", {
      size: "invisible"
    });
  }
});

document.getElementById("btn-back-login").addEventListener("click", () => {
  document.getElementById("phone-login-box").classList.add("hidden");
  document.getElementById("otp-verify-group").classList.add("hidden");
  document.getElementById("login-methods-box").classList.remove("hidden");
});

document.getElementById("btn-send-otp").addEventListener("click", () => {
  const code = document.getElementById("country-code").value;
  let rawNum = document.getElementById("phone-number").value.trim().replace(/[^0-9]/g, "");
  if (rawNum.startsWith("0")) rawNum = rawNum.substring(1);

  if (rawNum.length < 7) {
    alert("Masukkan nomor telepon yang valid.");
    return;
  }

  const fullPhone = code + rawNum;
  auth.signInWithPhoneNumber(fullPhone, recaptchaVerifier)
    .then((result) => {
      confirmationResult = result;
      document.getElementById("otp-verify-group").classList.remove("hidden");
      alert("Kode OTP siap diverifikasi untuk " + fullPhone);
    })
    .catch((err) => {
      if (err.code === "auth/operation-not-allowed") {
        alert(
          "Wilayah nomor (" + code + ") belum diaktifkan di Firebase.\n" +
          "Buka Firebase Console > Authentication > Settings > SMS region policy, lalu aktifkan negara tersebut."
        );
      } else {
        alert("Gagal mengirim OTP: " + err.message);
      }
      if (window.grecaptcha && recaptchaVerifier) {
        recaptchaVerifier.render().then((id) => grecaptcha.reset(id));
      }
    });
});

document.getElementById("btn-verify-otp").addEventListener("click", () => {
  const otp = document.getElementById("otp-code").value.trim();
  if (!confirmationResult || otp.length < 6) {
    alert("Masukkan 6 digit kode OTP.");
    return;
  }
  confirmationResult.confirm(otp).catch((err) => {
    alert("Kode OTP salah atau kedaluwarsa: " + err.message);
  });
});

// ==========================================
// NAVIGASI AUTH STATE & ONBOARDING PROFIL
// ==========================================
function switchScreen(screenId) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
  document.getElementById(screenId).classList.remove("hidden");
}

auth.onAuthStateChanged(async (user) => {
  if (!user) {
    switchScreen("auth-screen");
    return;
  }

  const snap = await db.ref("users/" + user.uid).once("value");
  if (snap.exists() && snap.val().nickname) {
    enterLobby(snap.val());
  } else {
    document.getElementById("input-nickname").value = user.displayName || "";
    if (user.photoURL) {
      selectedAvatarData = user.photoURL;
      document.getElementById("preview-avatar").src = user.photoURL;
    }
    renderDobWheels();
    switchScreen("onboarding-screen");
  }
});

// Upload Avatar Lokal
document.getElementById("avatar-file").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    selectedAvatarData = ev.target.result;
    document.getElementById("preview-avatar").src = selectedAvatarData;
  };
  reader.readAsDataURL(file);
});

// Pilih Gender
document.querySelectorAll(".gender-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".gender-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedGender = btn.dataset.gender;
  });
});

// Simpan Profil Onboarding
document.getElementById("btn-save-profile").addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user) return;

  const nickname = document.getElementById("input-nickname").value.trim();
  if (!nickname) {
    alert("Nama panggilan wajib diisi.");
    return;
  }

  const dobFormatted = `${dobState.year}-${String(dobState.month + 1).padStart(2, "0")}-${String(dobState.day).padStart(2, "0")}`;
  const shortId = Math.floor(100000 + Math.random() * 900000);

  const profileData = {
    uid: user.uid,
    pantalkId: shortId,
    nickname,
    gender: selectedGender,
    dob: dobFormatted,
    server: currentLang,
    avatar: selectedAvatarData,
    createdAt: Date.now()
  };

  await db.ref("users/" + user.uid).set(profileData);
  enterLobby(profileData);
});

function enterLobby(profile) {
  document.getElementById("lobby-avatar").src = profile.avatar || "assets/logo-pantalk.jpg";
  document.getElementById("lobby-name").textContent = profile.nickname;
  document.getElementById("lobby-meta").textContent =
    `ID: ${profile.pantalkId || "100001"} • ${(profile.server || currentLang).toUpperCase()}`;
  switchScreen("main-screen");
}

document.getElementById("btn-logout").addEventListener("click", () => {
  auth.signOut();
});

document.querySelectorAll(".srv-btn").forEach((btn) => {
  btn.addEventListener("click", () => applyLanguage(btn.dataset.lang));
});

// Mulai Deteksi IP & Roda Tanggal
detectRegionByIP();
renderDobWheels();
