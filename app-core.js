// ==========================================
// 1. INISIALISASI FIREBASE AMAN (ANTI CRASH)
// ==========================================
let auth = null;
let db = null;

try {
  if (typeof firebase !== "undefined") {
    if (!firebase.apps.length && typeof firebaseConfig !== "undefined") {
      firebase.initializeApp(firebaseConfig);
    }
    if (firebase.apps.length) {
      auth = firebase.auth();
      db = firebase.database();
    } else {
      console.error("Firebase belum terinisialisasi. Cek isi firebase-config.js");
    }
  } else {
    alert("Error: SDK Firebase gagal dimuat. Periksa koneksi internet.");
  }
} catch (err) {
  console.error("Firebase Init Error:", err);
}

// ==========================================
// 2. KAMUS MULTI-BAHASA (SEMUA SERVER)
// ==========================================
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
let dobState = { day: 1, month: 0, year: 2000 };

function checkFirebaseReady() {
  if (!auth) {
    alert(
      "Konfigurasi Firebase belum terbaca!\n" +
      "Pastikan file firebase-config.js berisi const firebaseConfig = { ... }; dan sudah di-upload ke GitHub."
    );
    return false;
  }
  return true;
}

function isTermsAgreed() {
  const cb = document.getElementById("agree-terms");
  if (cb && !cb.checked) {
    alert("Harap centang persetujuan Ketentuan Layanan & Kebijakan Privasi terlebih dahulu.");
    return false;
  }
  return true;
}

// ==========================================
// 3. PASANG EVENT TOMBOL LOGIN UTAMA
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
  // Tombol Buka Pemilih Akun Google
  const btnGoogleOpen = document.getElementById("btn-google-open");
  if (btnGoogleOpen) {
    btnGoogleOpen.addEventListener("click", () => {
      if (!isTermsAgreed() || !checkFirebaseReady()) return;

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
  }

  // Tombol Tutup Picker Google & Tambah Akun Google Baru
  const btnCloseGoogle = document.getElementById("btn-close-google-picker");
  if (btnCloseGoogle) {
    btnCloseGoogle.addEventListener("click", () => {
      document.getElementById("inapp-google-picker").classList.add("hidden");
      document.getElementById("login-methods-box").classList.remove("hidden");
    });
  }

  const btnGoogleNew = document.getElementById("btn-google-new-account");
  if (btnGoogleNew) {
    btnGoogleNew.addEventListener("click", () => {
      if (!isTermsAgreed() || !checkFirebaseReady()) return;
      triggerGoogleSignIn();
    });
  }

  // Tombol Login Facebook
  const btnFb = document.getElementById("btn-facebook-login");
  if (btnFb) {
    btnFb.addEventListener("click", () => {
      if (!isTermsAgreed() || !checkFirebaseReady()) return;

      const provider = new firebase.auth.FacebookAuthProvider();
      provider.addScope("public_profile");
      provider.addScope("email");

      auth.signInWithPopup(provider).catch((err) => {
        if (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment") {
          auth.signInWithRedirect(provider);
        } else if (err.code === "auth/account-exists-with-different-credential") {
          alert("Email Facebook ini sudah terdaftar memakai login Google/HP.");
        } else {
          alert("Facebook Login Error (" + err.code + "): " + err.message);
        }
      });
    });
  }

  // Tombol Buka Panel Login Telepon
  const btnShowPhone = document.getElementById("btn-show-phone");
  if (btnShowPhone) {
    btnShowPhone.addEventListener("click", () => {
      if (!isTermsAgreed() || !checkFirebaseReady()) return;

      document.getElementById("login-methods-box").classList.add("hidden");
      document.getElementById("phone-login-box").classList.remove("hidden");

      if (!recaptchaVerifier) {
        recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", {
          size: "invisible"
        });
      }
    });
  }

  // Tombol Kembali dari Panel Telepon
  const btnBackLogin = document.getElementById("btn-back-login");
  if (btnBackLogin) {
    btnBackLogin.addEventListener("click", () => {
      document.getElementById("phone-login-box").classList.add("hidden");
      document.getElementById("otp-verify-group").classList.add("hidden");
      document.getElementById("login-methods-box").classList.remove("hidden");
    });
  }

  // Tombol Kirim OTP
  const btnSendOtp = document.getElementById("btn-send-otp");
  if (btnSendOtp) {
    btnSendOtp.addEventListener("click", () => {
      if (!checkFirebaseReady()) return;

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
  }

  // Tombol Verifikasi OTP
  const btnVerifyOtp = document.getElementById("btn-verify-otp");
  if (btnVerifyOtp) {
    btnVerifyOtp.addEventListener("click", () => {
      const otp = document.getElementById("otp-code").value.trim();
      if (!confirmationResult || otp.length < 6) {
        alert("Masukkan 6 digit kode OTP.");
        return;
      }
      confirmationResult.confirm(otp).catch((err) => {
        alert("Kode OTP salah atau kedaluwarsa: " + err.message);
      });
    });
  }

  // Pilihan Server / Bahasa
  document.querySelectorAll(".srv-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyLanguage(btn.dataset.lang));
  });

  // Upload Avatar Lokal
  const avatarFile = document.getElementById("avatar-file");
  if (avatarFile) {
    avatarFile.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        selectedAvatarData = ev.target.result;
        document.getElementById("preview-avatar").src = selectedAvatarData;
      };
      reader.readAsDataURL(file);
    });
  }

  // Pilih Gender
  document.querySelectorAll(".gender-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".gender-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedGender = btn.dataset.gender;
    });
  });

  // Simpan Profil Onboarding
  const btnSaveProfile = document.getElementById("btn-save-profile");
  if (btnSaveProfile) {
    btnSaveProfile.addEventListener("click", async () => {
      if (!auth || !auth.currentUser) return;
      const user = auth.currentUser;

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
  }

  // Logout
  const btnLogout = document.getElementById("btn-logout");
  if (btnLogout) {
    btnLogout.addEventListener("click", () => {
      if (auth) auth.signOut();
    });
  }

  // Pantau Status Login Firebase
  if (auth) {
    auth.getRedirectResult().catch((err) => {
      if (err && err.code) console.error("Redirect Error:", err);
    });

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
  }

  // Inisialisasi Awal UI
  renderDobWheels();
  detectRegionByIP();
});

// ==========================================
// 4. FUNGSI PENDUKUNG
// ==========================================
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

function getDaysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function updateDobPreview() {
  const monthName = I18N[currentLang].months[dobState.month];
  document.getElementById("dob-preview-text").textContent =
    `${dobState.day} ${monthName} ${dobState.year}`;
}

function buildWheelColumn(colEl, items, currentValue, onSelect) {
  if (!colEl) return;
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
  if (!dayCol || !monthCol || !yearCol) return;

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
    renderDobWheels();
  });

  buildWheelColumn(yearCol, years, dobState.year, (val) => {
    dobState.year = val;
    renderDobWheels();
  });

  updateDobPreview();
}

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

function switchScreen(screenId) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
  document.getElementById(screenId).classList.remove("hidden");
}

function enterLobby(profile) {
  document.getElementById("lobby-avatar").src = profile.avatar || "assets/logo-pantalk.jpg";
  document.getElementById("lobby-name").textContent = profile.nickname;
  document.getElementById("lobby-meta").textContent =
    `ID: ${profile.pantalkId || "100001"} • ${(profile.server || currentLang).toUpperCase()}`;
  switchScreen("main-screen");
    }
  
