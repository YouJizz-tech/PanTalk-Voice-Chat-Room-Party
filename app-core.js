// ==========================================
// 1. GUNAKAN OBJEK FIREBASE DARI firebase-config.js
// ==========================================
const fbAuth = typeof auth !== "undefined" ? auth : firebase.auth();
const fbDb = typeof db !== "undefined" ? db : firebase.database();

// ==========================================
// 2. KAMUS MULTI-BAHASA & KONSTANTA KEAMANAN
// ==========================================
const I18N = {
  id: {
    dir: "ltr",
    subtitle: "Ruang Obrolan Suara & Pesta",
    google: "Lanjutkan dengan Google",
    fb: "Lanjutkan dengan Facebook",
    or: "ATAU",
    phone: "Masuk dengan Nomor Telepon",
    googleLoading: "Memuat akun Google...",
    sheetTitle: "Pilih akun",
    sheetSub: "untuk melanjutkan ke PanTalk",
    useAnother: "Gunakan akun lain",
    sheetFooter: "Untuk melanjutkan, Google akan membagikan nama, alamat email, dan foto profil Anda dengan PanTalk.",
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
    months: ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
  },
  en: {
    dir: "ltr",
    subtitle: "Voice Chat Rooms & Party",
    google: "Continue with Google",
    fb: "Continue with Facebook",
    or: "OR",
    phone: "Sign in with Phone Number",
    googleLoading: "Loading Google accounts...",
    sheetTitle: "Choose an account",
    sheetSub: "to continue to PanTalk",
    useAnother: "Use another account",
    sheetFooter: "To continue, Google will share your name, email address, and profile picture with PanTalk.",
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
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
  },
  ar: {
    dir: "rtl",
    subtitle: "غرف الدردشة الصوتية والحفلات",
    google: "المتابعة باستخدام Google",
    fb: "المتابعة باستخدام Facebook",
    or: "أو",
    phone: "تسجيل الدخول برقم الهاتف",
    googleLoading: "جارٍ تحميل حسابات Google...",
    sheetTitle: "اختيار حساب",
    sheetSub: "للمتابعة إلى PanTalk",
    useAnother: "استخدام حساب آخر",
    sheetFooter: "للمتابعة، ستشارك Google اسمك وعنوان بريدك الإلكتروني وصورة ملفك الشخصي مع PanTalk.",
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
    months: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
  }
};

const GOOGLE_AVATAR_COLORS = ["#8e24aa", "#d84315", "#8d6e63", "#5e35b1", "#00897b", "#c2185b", "#1e88e5", "#3949ab"];
const NEW_USER_BONUS_COINS = 400000;
const ALLOWED_HOSTS = ["youjizz-tech.github.io", "pantalk-308da.web.app", "pantalk-308da.firebaseapp.com"];

let currentLang = "id";
let selectedGender = "male";
let selectedAvatarData = "assets/logo-pantalk.jpg";
let editAvatarData = null;
let confirmationResult = null;
let recaptchaVerifier = null;
let dobState = { day: 1, month: 0, year: 2000 };
let activeUserProfile = null;

// ==========================================
// 3. SISTEM KEAMANAN 1 AKUN 1 PERANGKAT
// ==========================================
function showBlockedNotice() {
  const box = document.getElementById("blocked-notice-box");
  if (box) box.classList.remove("hidden");
}

function hideBlockedNotice() {
  const box = document.getElementById("blocked-notice-box");
  if (box) box.classList.add("hidden");
}

function isClonedOrSuspiciousApp() {
  const host = window.location.hostname;
  const ua = navigator.userAgent || "";
  if (host && !ALLOWED_HOSTS.includes(host) && host !== "localhost" && host !== "127.0.0.1") return true;
  if (navigator.webdriver) return true;
  const cloneSignatures = ["VirtualApp", "ParallelSpace", "DualSpace", "MultiAccount", "LBE_", "AppCloner"];
  if (cloneSignatures.some((sig) => ua.includes(sig))) return true;
  if (!window.indexedDB || !window.localStorage) return true;
  return false;
}

async function getHardwareDeviceId() {
  const parts = [
    navigator.userAgent,
    navigator.language,
    screen.width + "x" + screen.height + "x" + screen.colorDepth,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency || "0",
    navigator.deviceMemory || "0",
    navigator.platform || ""
  ];

  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.textBaseline = "top";
    ctx.font = "14px 'Arial'";
    ctx.fillStyle = "#00ff88";
    ctx.fillRect(10, 10, 80, 25);
    ctx.fillStyle = "#03121a";
    ctx.fillText("PanTalk-Device-Lock", 12, 14);
    parts.push(canvas.toDataURL());
  } catch (e) {
    parts.push("no-canvas");
  }

  try {
    const gl = document.createElement("canvas").getContext("webgl");
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (debugInfo) parts.push(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL));
  } catch (e) {
    parts.push("no-webgl");
  }

  const raw = parts.join("|||");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").substring(0, 32);
}

async function validateSingleDevicePolicy(uid) {
  if (isClonedOrSuspiciousApp()) return false;
  const deviceId = await getHardwareDeviceId();
  const localBoundUid = localStorage.getItem("pantalk_bound_uid");
  if (localBoundUid && localBoundUid !== uid) return false;

  const snap = await fbDb.ref("deviceRegistry/" + deviceId).once("value");
  const existing = snap.val();
  if (existing && existing.uid && existing.uid !== uid) return false;
  return true;
}

async function bindDeviceToUser(uid) {
  const deviceId = await getHardwareDeviceId();
  localStorage.setItem("pantalk_bound_uid", uid);
  localStorage.setItem("pantalk_device_id", deviceId);

  const deviceRef = fbDb.ref("deviceRegistry/" + deviceId);
  const snap = await deviceRef.once("value");
  if (!snap.exists()) {
    await deviceRef.set({ uid: uid, boundAt: Date.now() });
  }
  return deviceId;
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
// 4. INISIALISASI EVENT & NAVIGASI LOBBY/PROFIL
// ==========================================
function initPanTalkApp() {
  if (isClonedOrSuspiciousApp()) showBlockedNotice();

  // Google Login -> Jeda 3 Detik -> Sheet Akun
  const btnGoogleOpen = document.getElementById("btn-google-open");
  if (btnGoogleOpen) {
    btnGoogleOpen.onclick = () => {
      if (isClonedOrSuspiciousApp()) return showBlockedNotice();
      if (!isTermsAgreed()) return;

      const loaderModal = document.getElementById("google-loading-modal");
      loaderModal.classList.remove("hidden");

      setTimeout(() => {
        loaderModal.classList.add("hidden");
        renderInAppGoogleSheet();
        document.getElementById("inapp-google-sheet").classList.remove("hidden");
      }, 3000);
    };
  }

  const btnCloseSheet = document.getElementById("btn-close-google-sheet");
  if (btnCloseSheet) {
    btnCloseSheet.onclick = () => document.getElementById("inapp-google-sheet").classList.add("hidden");
  }

  const sheetBackdrop = document.getElementById("inapp-google-sheet");
  if (sheetBackdrop) {
    sheetBackdrop.onclick = (e) => {
      if (e.target === sheetBackdrop) sheetBackdrop.classList.add("hidden");
    };
  }

  const btnGoogleNew = document.getElementById("btn-google-new-account");
  if (btnGoogleNew) {
    btnGoogleNew.onclick = () => {
      document.getElementById("inapp-google-sheet").classList.add("hidden");
      triggerGoogleSignIn();
    };
  }

  // Facebook Login
  const btnFb = document.getElementById("btn-facebook-login");
  if (btnFb) {
    btnFb.onclick = () => {
      if (isClonedOrSuspiciousApp()) return showBlockedNotice();
      if (!isTermsAgreed()) return;

      const provider = new firebase.auth.FacebookAuthProvider();
      provider.addScope("public_profile");
      provider.addScope("email");

      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        fbAuth.signInWithRedirect(provider);
        return;
      }

      fbAuth.signInWithPopup(provider).catch((err) => {
        if (err.code === "auth/popup-blocked") fbAuth.signInWithRedirect(provider);
        else alert("Facebook Login Error: " + err.message);
      });
    };
  }

  // Telepon & OTP
  const btnShowPhone = document.getElementById("btn-show-phone");
  if (btnShowPhone) {
    btnShowPhone.onclick = () => {
      if (isClonedOrSuspiciousApp()) return showBlockedNotice();
      if (!isTermsAgreed()) return;

      document.getElementById("login-methods-box").classList.add("hidden");
      document.getElementById("phone-login-box").classList.remove("hidden");

      if (!recaptchaVerifier) {
        recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", { size: "invisible" });
      }
    };
  }

  const btnBackLogin = document.getElementById("btn-back-login");
  if (btnBackLogin) {
    btnBackLogin.onclick = () => {
      document.getElementById("phone-login-box").classList.add("hidden");
      document.getElementById("otp-verify-group").classList.add("hidden");
      document.getElementById("login-methods-box").classList.remove("hidden");
    };
  }

  const btnSendOtp = document.getElementById("btn-send-otp");
  if (btnSendOtp) {
    btnSendOtp.onclick = () => {
      const code = document.getElementById("country-code").value;
      let rawNum = document.getElementById("phone-number").value.trim().replace(/[^0-9]/g, "");
      if (rawNum.startsWith("0")) rawNum = rawNum.substring(1);
      if (rawNum.length < 7) return alert("Masukkan nomor telepon yang valid.");

      fbAuth.signInWithPhoneNumber(code + rawNum, recaptchaVerifier)
        .then((result) => {
          confirmationResult = result;
          document.getElementById("otp-verify-group").classList.remove("hidden");
          alert("Kode OTP terkirim ke " + code + rawNum);
        })
        .catch((err) => alert("Gagal mengirim OTP: " + err.message));
    };
  }

  const btnVerifyOtp = document.getElementById("btn-verify-otp");
  if (btnVerifyOtp) {
    btnVerifyOtp.onclick = () => {
      const otp = document.getElementById("otp-code").value.trim();
      if (!confirmationResult || otp.length < 6) return alert("Masukkan 6 digit kode OTP.");
      confirmationResult.confirm(otp).catch((err) => alert("Kode OTP salah: " + err.message));
    };
  }

  document.querySelectorAll(".srv-btn").forEach((btn) => {
    btn.onclick = () => applyLanguage(btn.dataset.lang);
  });

  // Upload Avatar Onboarding
  const avatarFile = document.getElementById("avatar-file");
  if (avatarFile) {
    avatarFile.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        selectedAvatarData = ev.target.result;
        document.getElementById("preview-avatar").src = selectedAvatarData;
      };
      reader.readAsDataURL(file);
    };
  }

  document.querySelectorAll(".gender-btn").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".gender-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedGender = btn.dataset.gender;
    };
  });

  // Simpan Profil Baru + Bonus 400.000 Koin
  const btnSaveProfile = document.getElementById("btn-save-profile");
  if (btnSaveProfile) {
    btnSaveProfile.onclick = async () => {
      const user = fbAuth.currentUser;
      if (!user) return;

      const nickname = document.getElementById("input-nickname").value.trim();
      if (!nickname) return alert("Nama panggilan wajib diisi.");

      btnSaveProfile.disabled = true;
      try {
        const isDeviceAllowed = await validateSingleDevicePolicy(user.uid);
        if (!isDeviceAllowed) {
          await fbAuth.signOut();
          switchScreen("auth-screen");
          showBlockedNotice();
          return;
        }

        const userRef = fbDb.ref("users/" + user.uid);
        const existingSnap = await userRef.once("value");
        if (existingSnap.exists() && (existingSnap.val().nickname || existingSnap.val().username)) {
          await bindDeviceToUser(user.uid);
          enterLobby(existingSnap.val());
          return;
        }

        const deviceId = await bindDeviceToUser(user.uid);
        const dobFormatted = `${dobState.year}-${String(dobState.month + 1).padStart(2, "0")}-${String(dobState.day).padStart(2, "0")}`;
        const shortId = Math.floor(100000 + Math.random() * 900000);

        const profileData = {
          uid: user.uid,
          pantalkId: shortId,
          nickname: nickname,
          username: nickname,
          gender: selectedGender,
          dob: dobFormatted,
          server: currentLang,
          avatar: selectedAvatarData,
          coins: NEW_USER_BONUS_COINS,
          diamonds: 0,
          deviceId: deviceId,
          newUserBonusClaimed: true,
          createdAt: Date.now()
        };

        await userRef.set(profileData);
        enterLobby(profileData);
      } catch (err) {
        alert("Gagal menyimpan profil: " + err.message);
      } finally {
        btnSaveProfile.disabled = false;
      }
    };
  }

  // Modal Buat Room Baru
  const btnOpenCreateRoom = document.getElementById("btn-open-create-room");
  if (btnOpenCreateRoom) {
    btnOpenCreateRoom.onclick = () => document.getElementById("create-room-modal").classList.remove("hidden");
  }
  const btnCancelCreateRoom = document.getElementById("btn-cancel-create-room");
  if (btnCancelCreateRoom) {
    btnCancelCreateRoom.onclick = () => document.getElementById("create-room-modal").classList.add("hidden");
  }
  const btnConfirmCreateRoom = document.getElementById("btn-confirm-create-room");
  if (btnConfirmCreateRoom) {
    btnConfirmCreateRoom.onclick = async () => {
      const user = fbAuth.currentUser;
      if (!user || !activeUserProfile) return;
      const title = document.getElementById("input-room-title").value.trim() || `Room ${activeUserProfile.nickname}`;
      const tag = document.getElementById("input-room-tag").value;
      const roomId = "room-" + (activeUserProfile.pantalkId || user.uid.substring(0, 6));

      await fbDb.ref("rooms/" + roomId + "/info").set({
        roomId,
        title,
        tag,
        hostName: activeUserProfile.nickname,
        hostAvatar: activeUserProfile.avatar || "assets/logo-pantalk.jpg",
        updatedAt: Date.now()
      });

      document.getElementById("create-room-modal").classList.add("hidden");
      if (typeof window.joinVoiceRoom === "function") {
        window.joinVoiceRoom(roomId, title);
      }
    };
  }

  // Modal Edit Profil Cepat
  const editAvatarFile = document.getElementById("edit-avatar-file");
  if (editAvatarFile) {
    editAvatarFile.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        editAvatarData = ev.target.result;
        document.getElementById("edit-preview-avatar").src = editAvatarData;
      };
      reader.readAsDataURL(file);
    };
  }
  const btnCancelEdit = document.getElementById("btn-cancel-edit-profile");
  if (btnCancelEdit) {
    btnCancelEdit.onclick = () => document.getElementById("edit-profile-modal").classList.add("hidden");
  }
  const btnConfirmEdit = document.getElementById("btn-confirm-edit-profile");
  if (btnConfirmEdit) {
    btnConfirmEdit.onclick = async () => {
      const user = fbAuth.currentUser;
      if (!user || !activeUserProfile) return;
      const newName = document.getElementById("edit-input-nickname").value.trim();
      if (!newName) return alert("Nama tidak boleh kosong.");

      const updates = { nickname: newName, username: newName };
      if (editAvatarData) updates.avatar = editAvatarData;

      await fbDb.ref("users/" + user.uid).update(updates);
      Object.assign(activeUserProfile, updates);
      enterLobby(activeUserProfile);
      document.getElementById("edit-profile-modal").classList.add("hidden");
    };
  }

  // Logout
  const btnLogout = document.getElementById("btn-logout");
  if (btnLogout) {
    btnLogout.onclick = () => fbAuth.signOut();
  }

  fbAuth.getRedirectResult().then((res) => {
    if (res && res.user && res.user.email) saveGoogleAccountHistory(res.user);
  }).catch(() => {});

  fbAuth.onAuthStateChanged(async (user) => {
    if (!user) {
      switchScreen("auth-screen");
      return;
    }

    const isDeviceAllowed = await validateSingleDevicePolicy(user.uid);
    if (!isDeviceAllowed) {
      await fbAuth.signOut();
      switchScreen("auth-screen");
      showBlockedNotice();
      return;
    }

    hideBlockedNotice();
    if (user.email) saveGoogleAccountHistory(user);

    try {
      const snap = await fbDb.ref("users/" + user.uid).once("value");
      if (snap.exists() && (snap.val().nickname || snap.val().username)) {
        await bindDeviceToUser(user.uid);
        enterLobby(snap.val());
        return;
      }
    } catch (e) {}

    document.getElementById("input-nickname").value = user.displayName || "";
    if (user.photoURL) {
      selectedAvatarData = user.photoURL;
      document.getElementById("preview-avatar").src = user.photoURL;
    }
    renderDobWheels();
    switchScreen("onboarding-screen");
  });

  renderDobWheels();
  detectRegionByIP();
  listenToLobbyRooms();
}

// ==========================================
// 5. FUNGSI LOBBY, PROFIL, GIFT & DRAWER
// ==========================================
window.switchLobbyTab = function(tabName) {
  const tabRooms = document.getElementById("tab-rooms");
  const tabProfile = document.getElementById("tab-profile");
  const btnRooms = document.getElementById("nav-btn-rooms");
  const btnProfile = document.getElementById("nav-btn-profile");

  if (tabName === "profile") {
    tabRooms.classList.add("hidden");
    tabProfile.classList.remove("hidden");
    btnRooms.classList.remove("active");
    btnProfile.classList.add("active");
  } else {
    tabProfile.classList.add("hidden");
    tabRooms.classList.remove("hidden");
    btnProfile.classList.remove("active");
    btnRooms.classList.add("active");
  }
};

window.openMyPersonalRoom = function() {
  if (!activeUserProfile) return;
  const roomId = "room-" + (activeUserProfile.pantalkId || "100001");
  const title = `Room ${activeUserProfile.nickname}`;
  if (typeof window.joinVoiceRoom === "function") {
    window.joinVoiceRoom(roomId, title);
  }
};

window.openEditProfileModal = function() {
  if (!activeUserProfile) return;
  editAvatarData = null;
  document.getElementById("edit-preview-avatar").src = activeUserProfile.avatar || "assets/logo-pantalk.jpg";
  document.getElementById("edit-input-nickname").value = activeUserProfile.nickname || "";
  document.getElementById("edit-profile-modal").classList.remove("hidden");
};

window.closeAllSheets = function() {
  ["gift-drawer", "game-drawer"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
};

window.openGiftDrawer = function() {
  closeAllSheets();
  const balEl = document.getElementById("gift-coin-balance");
  if (balEl && activeUserProfile) {
    balEl.textContent = "🪙 " + Number(activeUserProfile.coins || 0).toLocaleString("id-ID");
  }
  const drawer = document.getElementById("gift-drawer");
  if (drawer) drawer.classList.remove("hidden");
};

window.sendRoomGift = async function(giftName, cost) {
  const user = fbAuth.currentUser;
  if (!user || !activeUserProfile || !currentRoomId) return;

  const currentCoins = Number(activeUserProfile.coins || 0);
  if (currentCoins < cost) {
    alert("Koin tidak mencukupi untuk mengirim " + giftName);
    return;
  }

  const newCoins = currentCoins - cost;
  activeUserProfile.coins = newCoins;
  await fbDb.ref("users/" + user.uid + "/coins").set(newCoins);
  enterLobby(activeUserProfile);
  closeAllSheets();

  await fbDb.ref(`rooms/${currentRoomId}/messages`).push({
    sender: activeUserProfile.nickname,
    text: `mengirim ${giftName} (🪙 ${cost.toLocaleString("id-ID")})!`,
    isGift: true,
    timestamp: Date.now()
  });
};

function listenToLobbyRooms() {
  const grid = document.getElementById("room-list-grid");
  if (!grid) return;

  fbDb.ref("rooms").limitToLast(20).on("value", (snap) => {
    grid.innerHTML = "";
    const defaultCard = document.createElement("div");
    defaultCard.className = "room-card-item";
    defaultCard.innerHTML = `
      <div class="room-card-cover" style="background-image:url('assets/theme-default.jpg')">
        <span class="room-tag-pill">🎉 Official</span>
      </div>
      <div class="room-card-body">
        <div class="room-card-title">PanTalk Official Party</div>
        <div class="room-card-host">Host: PanTalk System</div>
      </div>
    `;
    defaultCard.onclick = () => window.joinVoiceRoom("official-party-01", "PanTalk Official Party");
    grid.appendChild(defaultCard);

    snap.forEach((child) => {
      const val = child.val() || {};
      const info = val.info;
      if (!info || info.roomId === "official-party-01") return;

      const card = document.createElement("div");
      card.className = "room-card-item";
      card.innerHTML = `
        <div class="room-card-cover" style="background-image:url('${info.hostAvatar || "assets/theme-default.jpg"}')">
          <span class="room-tag-pill">${info.tag || "🎉 Party"}</span>
        </div>
        <div class="room-card-body">
          <div class="room-card-title">${info.title}</div>
          <div class="room-card-host">Host: ${info.hostName}</div>
        </div>
      `;
      card.onclick = () => window.joinVoiceRoom(info.roomId, info.title);
      grid.appendChild(card);
    });
  });
}

// ==========================================
// 6. GOOGLE SHEET, BAHASA & RODA TANGGAL LAHIR
// ==========================================
function getSavedGoogleAccounts() {
  try { return JSON.parse(localStorage.getItem("pantalk_google_accounts") || "[]"); }
  catch { return []; }
}

function saveGoogleAccountHistory(user) {
  if (!user || !user.email) return;
  const list = getSavedGoogleAccounts().filter((a) => a.email !== user.email);
  list.unshift({ name: user.displayName || user.email.split("@")[0], email: user.email, photo: user.photoURL || "" });
  localStorage.setItem("pantalk_google_accounts", JSON.stringify(list.slice(0, 8)));
}

function renderInAppGoogleSheet() {
  const listEl = document.getElementById("saved-google-accounts");
  if (!listEl) return;
  listEl.innerHTML = "";
  getSavedGoogleAccounts().forEach((acc, index) => {
    const initial = (acc.name || acc.email || "G").trim().charAt(0).toUpperCase();
    const bgColor = GOOGLE_AVATAR_COLORS[index % GOOGLE_AVATAR_COLORS.length];
    const avatarHtml = acc.photo
      ? `<div class="sheet-avatar-circle"><img src="${acc.photo}" alt="${initial}" /></div>`
      : `<div class="sheet-avatar-circle" style="background:${bgColor}">${initial}</div>`;

    const rowBtn = document.createElement("button");
    rowBtn.type = "button";
    rowBtn.className = "sheet-account-row";
    rowBtn.innerHTML = `${avatarHtml}<div class="sheet-acc-details"><div class="sheet-acc-name">${acc.name}</div><div class="sheet-acc-email">${acc.email}</div></div>`;
    rowBtn.onclick = () => {
      document.getElementById("inapp-google-sheet").classList.add("hidden");
      triggerGoogleSignIn(acc.email);
    };
    listEl.appendChild(rowBtn);
  });
}

function triggerGoogleSignIn(loginHintEmail = null) {
  const provider = new firebase.auth.GoogleAuthProvider();
  const params = { prompt: "select_account" };
  if (loginHintEmail) params.login_hint = loginHintEmail;
  provider.setCustomParameters(params);

  fbAuth.signInWithPopup(provider)
    .then((res) => {
      if (res && res.user) {
        saveGoogleAccountHistory(res.user);
      }
    })
    .catch((err) => {
      if (err.code === "auth/popup-blocked") {
        fbAuth.signInWithRedirect(provider);
      } else if (err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") {
        alert("Login Google gagal (" + err.code + "): " + err.message);
      }
    });
}


  fbAuth.signInWithPopup(provider)
    .then((res) => saveGoogleAccountHistory(res.user))
    .catch((err) => {
      if (err.code === "auth/popup-blocked") fbAuth.signInWithRedirect(provider);
      else if (err.code !== "auth/popup-closed-by-user") alert("Google Login Error: " + err.message);
    });
}

function applyLanguage(lang) {
  currentLang = I18N[lang] ? lang : "en";
  const t = I18N[currentLang];
  document.documentElement.lang = currentLang;
  document.documentElement.dir = t.dir;

  document.querySelectorAll(".srv-btn").forEach((btn) => btn.classList.toggle("active", btn.dataset.lang === currentLang));
  document.getElementById("app-subtitle").textContent = t.subtitle;
  document.getElementById("txt-google-login").textContent = t.google;
  document.getElementById("txt-fb-login").textContent = t.fb;
  document.getElementById("txt-or").textContent = t.or;
  document.getElementById("txt-phone-login").textContent = t.phone;
  document.getElementById("txt-google-loading").textContent = t.googleLoading;
  document.getElementById("txt-sheet-title").textContent = t.sheetTitle;
  document.getElementById("txt-sheet-sub").textContent = t.sheetSub;
  document.getElementById("txt-use-another").textContent = t.useAnother;
  document.getElementById("txt-sheet-footer").textContent = t.sheetFooter;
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

function detectRegionByIP() {
  const browserLang = (navigator.language || "id").toLowerCase();
  if (browserLang.startsWith("ar")) {
    applyLanguage("ar");
    const cc = document.getElementById("country-code");
    if (cc) cc.value = "+966";
  } else if (browserLang.startsWith("en")) {
    applyLanguage("en");
  } else {
    applyLanguage("id");
    const cc = document.getElementById("country-code");
    if (cc) cc.value = "+62";
  }
}

function getDaysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function updateDobPreview() {
  const monthName = I18N[currentLang].months[dobState.month];
  document.getElementById("dob-preview-text").textContent = `${dobState.day} ${monthName} ${dobState.year}`;
}

function buildWheelColumn(colEl, items, currentValue, onSelect) {
  if (!colEl) return;
  colEl.innerHTML = "";
  items.forEach((item, idx) => {
    const div = document.createElement("div");
    div.className = "wheel-item" + (item.value === currentValue ? " selected" : "");
    div.textContent = item.label;
    div.onclick = () => colEl.scrollTo({ top: idx * 40, behavior: "smooth" });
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
      colEl.querySelectorAll(".wheel-item").forEach((el, i) => el.classList.toggle("selected", i === clampedIdx));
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

  const days = Array.from({ length: maxDays }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
  const months = I18N[currentLang].months.map((name, idx) => ({ value: idx, label: name }));
  const years = [];
  for (let y = 1950; y <= 2026; y++) years.push({ value: y, label: String(y) });

  buildWheelColumn(dayCol, days, dobState.day, (val) => { dobState.day = val; updateDobPreview(); });
  buildWheelColumn(monthCol, months, dobState.month, (val) => { dobState.month = val; renderDobWheels(); });
  buildWheelColumn(yearCol, years, dobState.year, (val) => { dobState.year = val; renderDobWheels(); });
  updateDobPreview();
}

function switchScreen(screenId) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
  const target = document.getElementById(screenId);
  if (target) target.classList.remove("hidden");
}

function enterLobby(profile) {
  activeUserProfile = profile;
  const displayName = profile.nickname || profile.username || "User";
  const formattedCoins = Number(profile.coins || 0).toLocaleString("id-ID");
  const formattedDiamonds = Number(profile.diamonds || 0).toLocaleString("id-ID");
  const avatarSrc = profile.avatar || "assets/logo-pantalk.jpg";

  document.getElementById("lobby-avatar").src = avatarSrc;
  document.getElementById("lobby-name").textContent = displayName;
  document.getElementById("lobby-meta").textContent = `ID: ${profile.pantalkId || "100001"} • 🪙 ${formattedCoins}`;

  document.getElementById("profile-page-avatar").src = avatarSrc;
  document.getElementById("profile-page-name").textContent = displayName;
  document.getElementById("profile-page-id").textContent = `ID: ${profile.pantalkId || "100001"}`;
  document.getElementById("profile-page-gender").textContent = profile.gender === "female" ? "♀ Perempuan" : "♂ Laki-laki";
  document.getElementById("profile-page-dob").textContent = `🎂 ${profile.dob || "2000-01-01"}`;
  document.getElementById("profile-page-coins").textContent = formattedCoins;
  document.getElementById("profile-page-diamonds").textContent = formattedDiamonds;

  switchScreen("screen-main");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPanTalkApp);
} else {
  initPanTalkApp();
    }
