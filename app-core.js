let detectedUserIP = "Unknown";
let detectedCountryName = "Indonesia";
let detectedCountryCode = "ID";
let detectedLangCode = "id"; // "id", "ar", "en"
let phoneConfirmationResult = null;
let selectedAvatarBase64 = "assets/logo-pantalk.jpg";
let avatarPickerTarget = "setup"; // "setup", "profile", atau "room"

// =========================================================
// 1. KAMUS MULTI-BAHASA OTOMATIS BERDASARKAN IP PENGGUNA
// =========================================================
const I18N_DICT = {
  id: {
    tagline: "Voice Chat Room&Party",
    btnGoogle: "Masuk dengan Google",
    btnFb: "Masuk dengan Facebook",
    btnPhone: "Masuk dengan Telepon",
    phoneTitle: "📱 Login Nomor Telepon",
    sendOtp: "Send OTP",
    verifyOtp: "Verifikasi & Masuk",
    cancelPhone: "← Kembali ke Pilihan Login",
    policyPrefix: "Saya telah menyetujui persyaratan",
    policyLink: "Kebijakan dan Policy >>",
    mustAgree: "Harap centang persetujuan Kebijakan dan Policy terlebih dahulu!",
    setupTitle: "Lengkapi Profil",
    setupSub: "Atur identitas akun PanTalk kamu",
    lblName: "Nama",
    lblDob: "Tanggal Lahir",
    lblCountry: "Country",
    lblGender: "Gender",
    male: "♂️ Pria",
    female: "♀️ Perempuan",
    lblInvite: "Kode Undangan",
    btnSaveProfile: "Simpan & Masuk PanTalk",
    pickPhotoTitle: "Pilih Sumber Foto",
    optCamera: "📸 Camera (Kamera Langsung)",
    optGallery: "🖼️ Gallery (Galeri Foto)"
  },
  ar: {
    tagline: "غرف الدردشة الصوتية والحفلات",
    btnGoogle: "تسجيل الدخول عبر Google",
    btnFb: "تسجيل الدخول عبر Facebook",
    btnPhone: "تسجيل الدخول برقم الهاتف",
    phoneTitle: "📱 تسجيل الدخول برقم الهاتف",
    sendOtp: "Send OTP",
    verifyOtp: "تأكيد والدخول",
    cancelPhone: "← العودة إلى خيارات الدخول",
    policyPrefix: "لقد وافقت على شروط",
    policyLink: "السياسة والخصوصية >>",
    mustAgree: "يرجى الموافقة على السياسة والخصوصية أولاً!",
    setupTitle: "إكمال الملف الشخصي",
    setupSub: "قم بإعداد هوية حساب PanTalk الخاص بك",
    lblName: "الاسم",
    lblDob: "تاريخ الميلاد",
    lblCountry: "الدولة",
    lblGender: "الجنس",
    male: "♂️ ذكر",
    female: "♀️ أنثى",
    lblInvite: "رمز الدعوة",
    btnSaveProfile: "حفظ والدخول إلى PanTalk",
    pickPhotoTitle: "اختر مصدر الصورة",
    optCamera: "📸 الكاميرا",
    optGallery: "🖼️ معرض الصور"
  },
  en: {
    tagline: "Voice Chat Room&Party",
    btnGoogle: "Continue with Google",
    btnFb: "Continue with Facebook",
    btnPhone: "Continue with Phone",
    phoneTitle: "📱 Phone Number Login",
    sendOtp: "Send OTP",
    verifyOtp: "Verify & Enter",
    cancelPhone: "← Back to Login Options",
    policyPrefix: "I have agreed to the terms of",
    policyLink: "Privacy & Policy >>",
    mustAgree: "Please check the Privacy & Policy agreement first!",
    setupTitle: "Complete Profile",
    setupSub: "Set up your PanTalk account identity",
    lblName: "Name",
    lblDob: "Date of Birth",
    lblCountry: "Country",
    lblGender: "Gender",
    male: "♂️ Male",
    female: "♀️ Female",
    lblInvite: "Invitation Code",
    btnSaveProfile: "Save & Enter PanTalk",
    pickPhotoTitle: "Select Photo Source",
    optCamera: "📸 Camera",
    optGallery: "🖼️ Gallery"
  }
};

async function detectIpAndApplyLanguage() {
  try {
    const res = await fetch("https://ipapi.co/json/");
    const geo = await res.json();
    detectedUserIP = geo.ip || "Unknown";
    detectedCountryName = geo.country_name || "Indonesia";
    detectedCountryCode = (geo.country_code || "ID").toUpperCase();

    const arabCountries = ["SA", "AE", "EG", "KW", "QA", "BH", "OM", "JO", "IQ", "LB", "MA", "DZ", "TN"];
    if (detectedCountryCode === "ID" || detectedCountryCode === "MY") detectedLangCode = "id";
    else if (arabCountries.includes(detectedCountryCode)) detectedLangCode = "ar";
    else detectedLangCode = "en";

    // Otomatis pilih kode negara telepon sesuai IP (ID, SA, AE, HK, dll.)
    const phoneCodeSel = document.getElementById("phone-country-code");
    if (phoneCodeSel) {
      for (let opt of phoneCodeSel.options) {
        if (opt.getAttribute("data-cc") === detectedCountryCode) {
          phoneCodeSel.value = opt.value;
          break;
        }
      }
    }

    // Otomatis pilih Country di form profil baru sesuai IP
    const countrySelect = document.getElementById("setup-country");
    if (countrySelect) {
      for (let opt of countrySelect.options) {
        if (opt.value.toLowerCase() === detectedCountryName.toLowerCase()) {
          countrySelect.value = opt.value;
          break;
        }
      }
    }
  } catch (e) {
    console.warn("Geo-IP fallback:", e);
  }

  const t = I18N_DICT[detectedLangCode] || I18N_DICT.en;
  const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt; };
  setTxt("t-tagline", t.tagline);
  setTxt("t-btn-google", t.btnGoogle);
  setTxt("t-btn-fb", t.btnFb);
  setTxt("t-btn-phone", t.btnPhone);
  setTxt("t-phone-title", t.phoneTitle);
  setTxt("t-send-otp", t.sendOtp);
  setTxt("t-verify-otp", t.verifyOtp);
  setTxt("t-cancel-phone", t.cancelPhone);
  setTxt("t-policy-prefix", t.policyPrefix);
  setTxt("t-policy-link", t.policyLink);
  setTxt("t-setup-title", t.setupTitle);
  setTxt("t-setup-sub", t.setupSub);
  setTxt("t-lbl-name", t.lblName);
  setTxt("t-lbl-dob", t.lblDob);
  setTxt("t-lbl-country", t.lblCountry);
  setTxt("t-lbl-gender", t.lblGender);
  setTxt("t-gender-male", t.male);
  setTxt("t-gender-female", t.female);
  setTxt("t-lbl-invite", t.lblInvite);
  setTxt("t-btn-save-profile", t.btnSaveProfile);
  setTxt("t-pick-photo-title", t.pickPhotoTitle);
  setTxt("t-opt-camera", t.optCamera);
  setTxt("t-opt-gallery", t.optGallery);
}

function isPolicyAgreed() {
  const chk = document.getElementById("agree-policy-check");
  if (chk && !chk.checked) {
    const t = I18N_DICT[detectedLangCode] || I18N_DICT.id;
    alert(t.mustAgree);
    return false;
  }
  return true;
}

window.openPolicyModal = function() {
  alert("Kebijakan & Policy PanTalk:\n1. Dilarang ujaran kebencian, SARA, dan konten dewasa di dalam Voice Room.\n2. Koin & Berlian adalah item virtual hiburan dalam aplikasi.\n3. Alamat IP masing-masing pengguna dicatat untuk keamanan sesi login dan pemilihan akun.");
};

// Helper mencatat IP setiap kali user login
async function recordUserIpSession(user, method) {
  if (!user) return;
  const safeIpKey = detectedUserIP.replace(/[.:]/g, "_");
  const sessionInfo = {
    ip: detectedUserIP,
    country: detectedCountryName,
    countryCode: detectedCountryCode,
    email: user.email || "",
    phone: user.phoneNumber || "",
    method: method,
    loginAt: Date.now()
  };
  await firebase.database().ref(`users/${user.uid}/lastLogin`).set(sessionInfo);
  await firebase.database().ref(`ipRegistry/${safeIpKey}/${user.uid}`).set({
    uid: user.uid,
    email: user.email || user.phoneNumber || "User",
    country: detectedCountryName,
    lastSeen: Date.now()
  });
}

// =========================================================
// 2. LOGIN GOOGLE (MEMUNCULKAN PILIHAN EMAIL + REKAM IP)
// =========================================================
window.loginWithGoogle = async function() {
  if (!isPolicyAgreed()) return;
  const provider = new firebase.auth.GoogleAuthProvider();
  // Memaksa popup menampilkan semua opsi email Google yang ada di perangkat/IP user
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const result = await firebase.auth().signInWithPopup(provider);
    if (result.user) {
      await recordUserIpSession(result.user, "google");
    }
  } catch (err) {
    alert("Login Google gagal: " + err.message);
  }
};

// =========================================================
// 3. LOGIN FACEBOOK (BERALIH KE HALAMAN BROWSER FACEBOOK)
// =========================================================
window.loginWithFacebook = async function() {
  if (!isPolicyAgreed()) return;
  const provider = new firebase.auth.FacebookAuthProvider();
  provider.setCustomParameters({ display: "page" });

  try {
    // Mengalihkan tampilan browser langsung ke halaman login resmi Facebook
    await firebase.auth().signInWithRedirect(provider);
  } catch (err) {
    alert("Login Facebook gagal: " + err.message);
  }
};

// =========================================================
// 4. LOGIN TELEPON (UBAH TABEL: KODE NEGARA + OTP + SEND OTP)
// =========================================================
window.togglePhoneForm = function(show) {
  if (show && !isPolicyAgreed()) return;
  const socialTable = document.getElementById("social-login-table");
  const phoneBox = document.getElementById("phone-otp-box");

  if (socialTable) socialTable.classList.toggle("hidden", show);
  if (phoneBox) phoneBox.classList.toggle("hidden", !show);

  if (show && !window.recaptchaVerifier) {
    window.recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", {
      size: "normal"
    });
  }
};

window.sendPhoneOTP = async function() {
  if (!isPolicyAgreed()) return;
  const codePrefix = document.getElementById("phone-country-code").value;
  let rawNum = document.getElementById("phone-number-input").value.trim();

  // Hilangkan angka 0 di depan jika user mengetik 0812...
  if (rawNum.startsWith("0")) rawNum = rawNum.substring(1);
  rawNum = rawNum.replace(/[^0-9]/g, "");

  if (!rawNum || rawNum.length < 6) {
    return alert("Masukkan nomor telepon yang valid sesuai kode negara!");
  }

  const fullPhoneNumber = codePrefix + rawNum;
  const sendBtn = document.getElementById("t-send-otp");
  if (sendBtn) sendBtn.disabled = true;

  try {
    phoneConfirmationResult = await firebase.auth().signInWithPhoneNumber(fullPhoneNumber, window.recaptchaVerifier);
    alert("Kode OTP telah dikirim ke " + fullPhoneNumber);
  } catch (err) {
    alert("Gagal mengirim OTP: " + err.message);
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
};

window.verifyPhoneOTP = async function() {
  const code = document.getElementById("otp-code-input").value.trim();
  if (!code || !phoneConfirmationResult) {
    return alert("Tekan Send OTP terlebih dahulu lalu masukkan 6 digit kode OTP!");
  }
  try {
    const res = await phoneConfirmationResult.confirm(code);
    if (res.user) {
      await recordUserIpSession(res.user, "phone");
    }
  } catch (err) {
    alert("Kode OTP salah atau kedaluwarsa: " + err.message);
  }
};

// =========================================================
// 5. CAMERA / GALLERY UNTUK FOTO PROFIL & FOTO RUANGAN
// =========================================================
window.openAvatarPickerSheet = function(targetMode) {
  avatarPickerTarget = targetMode || "setup";
  document.getElementById("avatar-picker-sheet").classList.remove("hidden");
};
window.closeAvatarPickerSheet = function() {
  document.getElementById("avatar-picker-sheet").classList.add("hidden");
};
window.triggerAvatarInput = function(source) {
  closeAvatarPickerSheet();
  const el = document.getElementById(source === "camera" ? "input-camera" : "input-gallery");
  if (el) el.click();
};
window.handleAvatarFile = function(input) {
  if (!input.files || !input.files[0]) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = async function() {
      const canvas = document.createElement("canvas");
      canvas.width = 250;
      canvas.height = 250;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, 250, 250);
      const compressedData = canvas.toDataURL("image/jpeg", 0.8);

      const user = firebase.auth().currentUser;
      if (avatarPickerTarget === "setup") {
        selectedAvatarBase64 = compressedData;
        document.getElementById("setup-avatar-preview").src = compressedData;
      } else if (avatarPickerTarget === "profile" && user) {
        await firebase.database().ref(`users/${user.uid}/avatar`).set(compressedData);
      } else if (avatarPickerTarget === "room" && typeof currentRoomId !== "undefined" && currentRoomId) {
        await firebase.database().ref(`rooms/${currentRoomId}/coverUrl`).set(compressedData);
        const coverEl = document.getElementById("active-room-cover");
        if (coverEl) coverEl.src = compressedData;
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(input.files[0]);
};

window.changeCurrentRoomCover = function() {
  openAvatarPickerSheet("room");
};

window.saveNewUserProfile = async function(e) {
  e.preventDefault();
  const user = firebase.auth().currentUser;
  if (!user) return;

  const name = document.getElementById("setup-name").value.trim();
  const dob = document.getElementById("setup-dob").value;
  const country = document.getElementById("setup-country").value;
  const genderEl = document.querySelector('input[name="setup-gender"]:checked');
  const gender = genderEl ? genderEl.value : "Pria";
  const inviteCode = document.getElementById("setup-invite").value.trim();

  if (!name || !dob) return alert("Nama dan Tanggal Lahir wajib diisi!");

  const pantalkId = Math.floor(100000 + Math.random() * 900000);
  await firebase.database().ref("users/" + user.uid).update({
    uid: user.uid,
    pantalkId: pantalkId,
    username: name,
    dob: dob,
    country: country,
    gender: gender,
    inviteCode: inviteCode,
    avatar: selectedAvatarBase64,
    activeTheme: "assets/theme-default.jpg",
    profileCompleted: true,
    coins: 400000,
    diamonds: 0,
    checkinDay: 0,
    lastCheckinDate: "",
    registeredIp: detectedUserIP,
    createdAt: Date.now()
  });

  enterMainDashboard(user.uid);
};

function enterMainDashboard(uid) {
  const authScreen = document.getElementById("screen-auth");
  const mainScreen = document.getElementById("screen-main");
  if (authScreen) {
    authScreen.classList.add("hidden");
    authScreen.classList.remove("active");
  }
  if (mainScreen) {
    mainScreen.classList.remove("hidden");
    mainScreen.classList.add("active");
  }
  loadUserProfile(uid);
  loadRoomList();
  loadMoments();
}

// =========================================================
// 6. TOKO TEMA RUANGAN (GAMBAR 4 DEFAULT + TEMA BERBAYAR)
// =========================================================
const ROOM_THEMES = [
  { id: "default_planet", name: "Emerald Planet (Resmi)", price: 0, url: "assets/theme-default.jpg" },
  { id: "neon_wave", name: "Cyber Wave", price: 50000, url: "assets/bg-auth.jpg" },
  { id: "aurora_lotus", name: "Aurora Lotus", price: 150000, url: "assets/bg-main.jpg" }
];

window.openRoomThemeStore = async function() {
  if (typeof closeAllSheets === "function") closeAllSheets();
  const user = firebase.auth().currentUser;
  const grid = document.getElementById("room-theme-list");
  const modal = document.getElementById("room-theme-modal");
  if (!user || !grid || !modal) return;

  const snap = await firebase.database().ref("users/" + user.uid).once("value");
  const data = snap.val() || {};
  const owned = data.ownedThemes || { default_planet: true };
  const activeUrl = data.activeTheme || "assets/theme-default.jpg";

  grid.innerHTML = "";
  ROOM_THEMES.forEach((th) => {
    const isOwned = th.price === 0 || owned[th.id];
    const isUsed = activeUrl === th.url;
    const card = document.createElement("div");
    card.className = "theme-card";
    card.innerHTML = `
      <img src="${th.url}" alt="${th.name}">
      <h5>${th.name}</h5>
      <button type="button">${isUsed ? "Sedang Dipakai" : (isOwned ? "Pasang Tema" : "🪙 " + th.price.toLocaleString("id-ID"))}</button>
    `;
    card.querySelector("button").onclick = async () => {
      if (isOwned) {
        await applyRoomTheme(th.url);
      } else {
        if ((data.coins || 0) < th.price) return alert("Koin tidak cukup!");
        if (!confirm(`Beli tema "${th.name}" seharga ${th.price.toLocaleString("id-ID")} Koin?`)) return;
        await firebase.database().ref("users/" + user.uid).update({
          coins: (data.coins || 0) - th.price,
          [`ownedThemes/${th.id}`]: true
        });
        await applyRoomTheme(th.url);
      }
      openRoomThemeStore();
    };
    grid.appendChild(card);
  });

  modal.classList.remove("hidden");
};

async function applyRoomTheme(themeUrl) {
  const user = firebase.auth().currentUser;
  if (!user) return;
  await firebase.database().ref(`users/${user.uid}/activeTheme`).set(themeUrl);
  const roomScreen = document.getElementById("screen-room");
  if (roomScreen) roomScreen.style.backgroundImage = `url('${themeUrl}')`;
  if (typeof currentRoomId !== "undefined" && currentRoomId) {
    await firebase.database().ref(`rooms/${currentRoomId}/themeUrl`).set(themeUrl);
  }
}

// =========================================================
// 7. PEMANTAU STATUS AUTENTIKASI & NAVIGASI UTAMA
// =========================================================
document.addEventListener("DOMContentLoaded", () => {
  detectIpAndApplyLanguage();

  // Tangkap hasil redirect saat kembali dari halaman browser Facebook
  firebase.auth().getRedirectResult().then(async (res) => {
    if (res && res.user) {
      await recordUserIpSession(res.user, "facebook");
    }
  }).catch((err) => {
    if (err && err.message) console.warn("Redirect info:", err.message);
  });

  firebase.auth().onAuthStateChanged(async (user) => {
    const authScreen = document.getElementById("screen-auth");
    const mainScreen = document.getElementById("screen-main");
    const stepLogin = document.getElementById("auth-step-login");
    const stepProfile = document.getElementById("auth-step-profile");

    if (user) {
      const snap = await firebase.database().ref("users/" + user.uid).once("value");
      const data = snap.val();

      if (!data || !data.profileCompleted) {
        if (authScreen) authScreen.classList.remove("hidden");
        if (mainScreen) mainScreen.classList.add("hidden");
        if (stepLogin) stepLogin.classList.add("hidden");
        if (stepProfile) stepProfile.classList.remove("hidden");
        if (user.displayName) document.getElementById("setup-name").value = user.displayName;
      } else {
        enterMainDashboard(user.uid);
      }
    } else {
      if (authScreen) authScreen.classList.remove("hidden");
      if (mainScreen) mainScreen.classList.add("hidden");
      if (stepLogin) stepLogin.classList.remove("hidden");
      if (stepProfile) stepProfile.classList.add("hidden");
    }
  });
});

window.switchMainTab = function(tabName, btnEl) {
  document.querySelectorAll(".tab-view").forEach(sec => {
    sec.classList.add("hidden");
    sec.classList.remove("active");
  });
  const target = document.getElementById("view-" + tabName);
  if (target) {
    target.classList.remove("hidden");
    target.classList.add("active");
  }
  document.querySelectorAll(".nav-btn").forEach(nav => nav.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
};

window.loadRoomList = function() {
  const container = document.getElementById("room-list");
  if (!container) return;

  firebase.database().ref("rooms").on("value", (snapshot) => {
    container.innerHTML = "";
    if (!snapshot.exists()) {
      container.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:24px;grid-column:1/-1;">Belum ada ruang suara aktif. Tekan <b>+ Buat Room</b> untuk mulai!</div>`;
      return;
    }
    snapshot.forEach((child) => {
      const room = child.val();
      const cover = room.coverUrl || "assets/logo-pantalk.jpg";
      const card = document.createElement("div");
      card.className = "room-card";
      card.innerHTML = `
        <img src="${cover}" style="width:100%;height:88px;object-fit:cover;border-radius:10px;margin-bottom:6px;">
        <span class="live-pill">LIVE</span>
        <h4>${room.title || "PanTalk Party"}</h4>
        <p>Host: ${room.hostName || "User"}</p>
      `;
      card.onclick = () => {
        if (typeof joinVoiceRoom === "function") {
          const roomScreen = document.getElementById("screen-room");
          const coverEl = document.getElementById("active-room-cover");
          if (roomScreen) roomScreen.style.backgroundImage = `url('${room.themeUrl || "assets/theme-default.jpg"}')`;
          if (coverEl) coverEl.src = cover;
          joinVoiceRoom(child.key, room.title);
        }
      };
      container.appendChild(card);
    });
  });
};

window.createNewRoom = async function() {
  const user = firebase.auth().currentUser;
  if (!user) return;
  const title = prompt("Masukkan Nama Ruang Suara:", "PanTalk Party Asia & Timur Tengah");
  if (!title) return;

  const snap = await firebase.database().ref("users/" + user.uid).once("value");
  const profile = snap.val() || {};
  const roomId = "RM" + Math.floor(10000 + Math.random() * 90000);
  const userTheme = profile.activeTheme || "assets/theme-default.jpg";

  await firebase.database().ref("rooms/" + roomId).set({
    title: title,
    hostUid: user.uid,
    hostName: profile.username || "User",
    coverUrl: "assets/logo-pantalk.jpg",
    themeUrl: userTheme,
    createdAt: Date.now()
  });

  const roomScreen = document.getElementById("screen-room");
  const coverEl = document.getElementById("active-room-cover");
  if (roomScreen) roomScreen.style.backgroundImage = `url('${userTheme}')`;
  if (coverEl) coverEl.src = "assets/logo-pantalk.jpg";

  if (typeof joinVoiceRoom === "function") joinVoiceRoom(roomId, title);
};

window.loadUserProfile = function(uid) {
  firebase.database().ref("users/" + uid).on("value", (snap) => {
    const data = snap.val();
    if (!data) return;
    const coinsFormatted = (data.coins || 0).toLocaleString("id-ID");
    const diamondsFormatted = (data.diamonds || 0).toLocaleString("id-ID");

    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
    setEl("hdr-coins", coinsFormatted);
    setEl("hdr-diamonds", diamondsFormatted);
    setEl("prof-coins", coinsFormatted);
    setEl("prof-diamonds", diamondsFormatted);
    setEl("modal-coins", coinsFormatted);
    setEl("modal-diamonds", diamondsFormatted);
    setEl("gift-wallet-bal", coinsFormatted);
    setEl("prof-name", data.username);
    setEl("prof-uid", `ID: ${data.pantalkId || "000000"} • ${data.country || ""}`);

    const avatarImg = document.getElementById("prof-avatar-img");
    if (avatarImg) avatarImg.src = data.avatar || "assets/logo-pantalk.jpg";
  });
};

window.postMoment = async function() {
  const user = firebase.auth().currentUser;
  const input = document.getElementById("moment-input");
  if (!user || !input || !input.value.trim()) return;
  const text = input.value.trim();
  input.value = "";
  const snap = await firebase.database().ref("users/" + user.uid).once("value");
  const profile = snap.val() || {};
  await firebase.database().ref("moments").push({
    uid: user.uid,
    username: profile.username || "User",
    text: text,
    timestamp: Date.now()
  });
};

window.loadMoments = function() {
  const feed = document.getElementById("moment-feed");
  if (!feed) return;
  firebase.database().ref("moments").limitToLast(20).on("value", (snap) => {
    feed.innerHTML = "";
    const items = [];
    snap.forEach((c) => items.unshift(c.val()));
    items.forEach((m) => {
      const div = document.createElement("div");
      div.className = "moment-item";
      div.innerHTML = `<b>${m.username}</b><p>${m.text}</p>`;
      feed.appendChild(div);
    });
  });
};

window.logoutUser = function() {
  firebase.auth().signOut();
};