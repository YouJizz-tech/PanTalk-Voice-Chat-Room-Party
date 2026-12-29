const fbAuth = typeof auth !== "undefined" ? auth : firebase.auth();
const fbDb = typeof db !== "undefined" ? db : firebase.database();

const I18N = {
  id: { dir: "ltr", subtitle: "Ruang Obrolan Suara & Pesta", google: "Lanjutkan dengan Google", fb: "Lanjutkan dengan Facebook", or: "ATAU", phone: "Masuk dengan Nomor Telepon", googleLoading: "Memuat akun Google...", sheetTitle: "Pilih akun", sheetSub: "untuk melanjutkan ke PanTalk", useAnother: "Gunakan akun lain", sheetFooter: "Untuk melanjutkan, Google akan membagikan nama, alamat email, dan foto profil Anda dengan PanTalk.", sendOtp: "Kirim Kode OTP", verifyOtp: "Verifikasi & Masuk", backLogin: "← Kembali ke Pilihan Login", terms: "Saya menyetujui Ketentuan Layanan & Kebijakan Privasi", setupProfile: "Lengkapi Profil Anda", changePhoto: "Ganti Foto Profil", nicknameLbl: "Nama Panggilan", genderLbl: "Jenis Kelamin", dobLbl: "Tanggal Lahir", saveProfile: "Masuk ke PanTalk", welcome: "Ruang obrolan suara resmi", months: ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"] },
  en: { dir: "ltr", subtitle: "Voice Chat Rooms & Party", google: "Continue with Google", fb: "Continue with Facebook", or: "OR", phone: "Sign in with Phone Number", googleLoading: "Loading Google accounts...", sheetTitle: "Choose an account", sheetSub: "to continue to PanTalk", useAnother: "Use another account", sheetFooter: "To continue, Google will share your name, email address, and profile picture with PanTalk.", sendOtp: "Send OTP Code", verifyOtp: "Verify & Sign In", backLogin: "← Back to Login Options", terms: "I agree to the Terms of Service & Privacy Policy", setupProfile: "Complete Your Profile", changePhoto: "Change Profile Photo", nicknameLbl: "Nickname", genderLbl: "Gender", dobLbl: "Date of Birth", saveProfile: "Enter PanTalk", welcome: "Official voice chat room", months: ["January","February","March","April","May","June","July","August","September","October","November","December"] },
  ar: { dir: "rtl", subtitle: "غرف الدردشة الصوتية والحفلات", google: "المتابعة باستخدام Google", fb: "المتابعة باستخدام Facebook", or: "أو", phone: "تسجيل الدخول برقم الهاتف", googleLoading: "جارٍ تحميل حسابات Google...", sheetTitle: "اختيار حساب", sheetSub: "للمتابعة إلى PanTalk", useAnother: "استخدام حساب آخر", sheetFooter: "للمتابعة، ستشارك Google اسمك وعنوان بريدك الإلكتروني وصورة ملفك الشخصي مع PanTalk.", sendOtp: "إرسال رمز التحقق", verifyOtp: "تأكيد والدخول", backLogin: "→ العودة إلى خيارات الدخول", terms: "أوافق على شروط الخدمة وسياسة الخصوصية", setupProfile: "أكمل ملفك الشخصي", changePhoto: "تغيير الصورة الشخصية", nicknameLbl: "الاسم المستعار", genderLbl: "الجنس", dobLbl: "تاريخ الميلاد", saveProfile: "الدخول إلى PanTalk", welcome: "غرفة الدردشة الصوتية الرسمية", months: ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"] }
};

const ALLOWED_HOSTS = ["youjizz-tech.github.io", "pantalk-308da.web.app", "pantalk-308da.firebaseapp.com"];
const GOOGLE_WEB_CLIENT_ID = "896153022044-4b4mjm3irdjsedp7ct31349r5p0iqgl0.apps.googleusercontent.com";
const GOOGLE_AVATAR_COLORS = ["#8e24aa", "#d84315", "#00897b", "#1e88e5", "#c2185b"];
const REGION_FLAGS = { ID:"🇮🇩", MY:"🇲🇾", TW:"🇹🇼", HK:"🇭🇰", VN:"🇻🇳", IN:"🇮🇳", BD:"🇧🇩", PK:"🇵🇰", AR:"🇸🇦", ALL:"🌐" };

const SYSTEM_NOTIF_TYPES = ["level", "vip", "event", "svip", "topup", "new_user_bonus"];
const SYSTEM_TYPE_LABELS = {
  level: "Naik Level",
  vip: "VIP",
  event: "Event",
  svip: "SVIP",
  topup: "Koin Top Up Masuk",
  new_user_bonus: "Bonus Koin Pengguna Baru"
};
const OFFICIAL_MSG_TYPES = ["update"];

let currentLang = "id";
let selectedGender = "male";
let selectedAvatarData = "assets/logo-pantalk.jpg";
let createRoomPhotoData = "assets/logo-pantalk.jpg";
let editAvatarData = null;
let confirmationResult = null;
let recaptchaVerifier = null;
let dobState = { day: 1, month: 0, year: 2000 };
let activeUserProfile = null;
let currentLobbyCategory = "popular";
let lobbySearchQuery = "";

// Status Google Identity Services (GIS)
let isGsiInitialized = false;
let isGoogleSignInBusy = false;
let gsiRetryTimer = null;

// Referensi listener aktif agar tidak duplikat dan bersih saat logout
let userDiamondsRef = null;
let userDiamondsHandler = null;
let lobbyRoomsRef = null;
let lobbyRoomsHandler = null;
let cachedLobbyRooms = [];

// ========================================================
// PELACAK JEJAK LOGIN & GOOGLE IDENTITY SERVICES (GIS)
// ========================================================
function logAuthTrace(step) {
  try {
    const logs = JSON.parse(localStorage.getItem("pt_auth_trace") || "[]");
    logs.push(new Date().toLocaleTimeString("id-ID") + " | " + step);
    localStorage.setItem("pt_auth_trace", JSON.stringify(logs.slice(-12)));
  } catch (e) {}
}

function clearAuthTrace() {
  try {
    localStorage.removeItem("pt_auth_trace");
  } catch (e) {}
}

function showLastAuthTraceIfAny() {
  try {
    const logs = JSON.parse(localStorage.getItem("pt_auth_trace") || "[]");
    if (logs.length) {
      alert("JEJAK LOGIN TERAKHIR:\n" + logs.join("\n"));
      clearAuthTrace();
    }
  } catch (e) {}
}

function handleGoogleCredentialResponse(response) {
  logAuthTrace("GIS credential diterima");
  if (!response || !response.credential) {
    logAuthTrace("GIS credential kosong");
    return alert("Token Google tidak diterima. Silakan coba lagi.");
  }
  if (isGoogleSignInBusy) {
    logAuthTrace("GIS diabaikan (sedang proses)");
    return;
  }
  isGoogleSignInBusy = true;

  const sheet = document.getElementById("inapp-google-sheet");
  const loading = document.getElementById("google-loading-modal");
  sheet?.classList.add("hidden");
  loading?.classList.remove("hidden");

  const credential = firebase.auth.GoogleAuthProvider.credential(response.credential);
  fbAuth.signInWithCredential(credential)
    .then((res) => {
      logAuthTrace("signInWithCredential SUKSES");
      if (res && res.user) saveGoogleAccountHistory(res.user);
      sheet?.classList.add("hidden");
    })
    .catch((err) => {
      const code = err && err.code ? err.code : "unknown";
      const msg = err && err.message ? err.message : String(err);
      logAuthTrace("signInWithCredential ERROR: " + code);
      alert("Login Google gagal [" + code + "]: " + msg);
    })
    .finally(() => {
      isGoogleSignInBusy = false;
      loading?.classList.add("hidden");
    });
}

function initGoogleIdentitySignIn(shouldRender = false) {
  if (!GOOGLE_WEB_CLIENT_ID || GOOGLE_WEB_CLIENT_ID.startsWith("ISI_")) {
    console.warn("GOOGLE_WEB_CLIENT_ID belum diisi.");
    return;
  }

  if (gsiRetryTimer) {
    clearInterval(gsiRetryTimer);
    gsiRetryTimer = null;
  }

  const setupGsi = () => {
    if (!(window.google && window.google.accounts && window.google.accounts.id)) {
      return false;
    }
    try {
      if (!isGsiInitialized) {
        google.accounts.id.initialize({
          client_id: GOOGLE_WEB_CLIENT_ID,
          callback: handleGoogleCredentialResponse,
          ux_mode: "popup",
          context: "signin",
          auto_select: false
        });
        isGsiInitialized = true;
        logAuthTrace("GIS initialize OK");
      }
      if (shouldRender) {
        const wrap = document.getElementById("google-gsi-btn-wrap");
        if (wrap) {
          wrap.innerHTML = "";
          const rawWidth = wrap.getBoundingClientRect ? wrap.getBoundingClientRect().width : wrap.clientWidth;
          const btnWidth = rawWidth >= 200 ? Math.min(280, Math.floor(rawWidth)) : 260;
          google.accounts.id.renderButton(wrap, {
            theme: "outline",
            size: "large",
            shape: "pill",
            text: "continue_with",
            width: btnWidth
          });
          logAuthTrace("GIS renderButton OK");
        } else {
          logAuthTrace("WARNING: #google-gsi-btn-wrap tidak ditemukan");
        }
      }
    } catch (err) {
      logAuthTrace("GIS ERROR: " + (err && err.message ? err.message : String(err)));
    }
    return true;
  };

  if (setupGsi()) return;

  let tries = 0;
  gsiRetryTimer = setInterval(() => {
    tries++;
    if (setupGsi()) {
      clearInterval(gsiRetryTimer);
      gsiRetryTimer = null;
    } else if (tries >= 25) {
      clearInterval(gsiRetryTimer);
      gsiRetryTimer = null;
      logAuthTrace("GIS script gagal/lambat dimuat");
      if (shouldRender) {
        const wrap = document.getElementById("google-gsi-btn-wrap");
        if (wrap) {
          wrap.innerHTML = `<span style="color:#94a3b8;font-size:12px;text-align:center;">Tombol Google gagal dimuat. Periksa koneksi lalu buka ulang.</span>`;
        }
      }
    }
  }, 300);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getRecentRooms() {
  try { return JSON.parse(localStorage.getItem("pantalk_recent_rooms") || "[]"); } catch { return []; }
}
window.saveRecentRoom = function(info) {
  if (!info || !info.roomId) return;
  const list = getRecentRooms().filter(r => r.roomId !== info.roomId);
  list.unshift({ ...info, visitedAt: Date.now() });
  localStorage.setItem("pantalk_recent_rooms", JSON.stringify(list.slice(0, 30)));
};

function getFollowedRooms() {
  try { return JSON.parse(localStorage.getItem("pantalk_followed_rooms") || "[]"); } catch { return []; }
}
window.saveFollowedRoom = function(info) {
  if (!info || !info.roomId) return;
  const list = getFollowedRooms().filter(r => r.roomId !== info.roomId);
  list.unshift({ ...info, followedAt: Date.now() });
  localStorage.setItem("pantalk_followed_rooms", JSON.stringify(list));
};

function showBlockedNotice() { document.getElementById("blocked-notice-box")?.classList.remove("hidden"); }
function hideBlockedNotice() { document.getElementById("blocked-notice-box")?.classList.add("hidden"); }

function isClonedOrSuspiciousApp() {
  const host = window.location.hostname;
  const ua = navigator.userAgent || "";
  if (host && !ALLOWED_HOSTS.includes(host) && host !== "localhost" && host !== "127.0.0.1") return true;
  if (navigator.webdriver) return true;
  if (["VirtualApp","ParallelSpace","DualSpace","MultiAccount","LBE_","AppCloner"].some(s => ua.includes(s))) return true;
  return !window.indexedDB || !window.localStorage;
}

async function getHardwareDeviceId() {
  const parts = [navigator.userAgent, navigator.language, `${screen.width}x${screen.height}`, new Date().getTimezoneOffset(), navigator.hardwareConcurrency || "0"];
  try {
    const c = document.createElement("canvas"), ctx = c.getContext("2d");
    ctx.fillStyle = "#00ff88"; ctx.fillRect(10,10,80,25);
    ctx.fillStyle = "#03121a"; ctx.fillText("PanTalk-Lock",12,14);
    parts.push(c.toDataURL());
  } catch (e) {}
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|||")));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,"0")).join("").substring(0,32);
}

async function validateSingleDevicePolicy(uid) {
  if (isClonedOrSuspiciousApp()) {
    logAuthTrace("policy fail: cloned/host=" + window.location.hostname);
    return false;
  }
  const deviceId = await getHardwareDeviceId();
  const localUid = localStorage.getItem("pantalk_bound_uid");
  if (localUid && localUid !== uid) {
    logAuthTrace("policy fail: localUid berbeda");
    return false;
  }
  const snap = await fbDb.ref("deviceRegistry/" + deviceId).once("value");
  const existing = snap.val();
  if (existing && existing.uid && existing.uid !== uid) {
    logAuthTrace("policy fail: deviceRegistry uid berbeda");
    return false;
  }
  return true;
}

async function bindDeviceToUser(uid) {
  const deviceId = await getHardwareDeviceId();
  localStorage.setItem("pantalk_bound_uid", uid);
  const ref = fbDb.ref("deviceRegistry/" + deviceId);
  if (!(await ref.once("value")).exists()) await ref.set({ uid, boundAt: Date.now() });
  return deviceId;
}

function stopActiveUserWallet() {
  if (userDiamondsRef && userDiamondsHandler) {
    userDiamondsRef.off("value", userDiamondsHandler);
    userDiamondsRef = null;
    userDiamondsHandler = null;
  }
}

function listenActiveUserWallet(uid) {
  if (!uid) return;
  stopActiveUserWallet();

  userDiamondsRef = fbDb.ref("users/" + uid + "/diamonds");
  userDiamondsHandler = (snap) => {
    const diamonds = Number(snap.val() || 0);
    if (activeUserProfile) activeUserProfile.diamonds = diamonds;
    if (typeof userProfile !== "undefined" && userProfile) userProfile.diamonds = diamonds;

    const walletDia = document.getElementById("wallet-diamond-balance");
    if (walletDia) walletDia.textContent = diamonds.toLocaleString("id-ID");
  };
  userDiamondsRef.on("value", userDiamondsHandler, (err) => console.warn("Wallet diamonds error:", err.message));
}

function stopLobbyRoomsListener() {
  if (lobbyRoomsRef && lobbyRoomsHandler) {
    lobbyRoomsRef.off("value", lobbyRoomsHandler);
    lobbyRoomsRef = null;
    lobbyRoomsHandler = null;
  }
}

function stopAllUserListeners() {
  stopActiveUserWallet();
  stopLobbyRoomsListener();
  if (window.M2V_DB && typeof window.M2V_DB.stopAllWatchers === "function") {
    window.M2V_DB.stopAllWatchers();
  }
}

function readImage(file, cb) {
  if (!file) return;
  const r = new FileReader();
  r.onload = (ev) => cb(ev.target.result);
  r.readAsDataURL(file);
}

function getSavedGoogleAccounts() {
  try { return JSON.parse(localStorage.getItem("pantalk_google_accounts") || "[]"); } catch { return []; }
}
function saveGoogleAccountHistory(u) {
  if (!u || !u.email) return;
  const list = getSavedGoogleAccounts().filter(a => a.email !== u.email);
  list.unshift({ name: u.displayName || u.email.split("@")[0], email: u.email, photo: u.photoURL || "" });
  localStorage.setItem("pantalk_google_accounts", JSON.stringify(list.slice(0, 8)));
}
function renderInAppGoogleSheet() {
  const el = document.getElementById("saved-google-accounts");
  if (!el) return;
  el.innerHTML = "";
  getSavedGoogleAccounts().forEach((acc, i) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "sheet-account-row";
    const safePhoto = acc.photo ? String(acc.photo).replace(/"/g, "&quot;") : "";
    row.innerHTML = `<div class="sheet-avatar-circle" style="background:${GOOGLE_AVATAR_COLORS[i%5]}">${safePhoto ? `<img src="${safePhoto}" alt="">` : escapeHtml((acc.name || "U")[0].toUpperCase())}</div><div><div class="sheet-acc-name">${escapeHtml(acc.name)}</div><div class="sheet-acc-email">${escapeHtml(acc.email)}</div></div>`;
    row.onclick = (e) => {
      e.preventDefault();
      logAuthTrace("klik saved account (fallback popup)");
      document.getElementById("inapp-google-sheet")?.classList.add("hidden");
      triggerGoogleSignIn(acc.email);
    };
    el.appendChild(row);
  });
}

function triggerGoogleSignIn(loginHintEmail = null) {
  logAuthTrace("triggerGoogleSignIn (popup fallback)");
  const provider = new firebase.auth.GoogleAuthProvider();
  const params = { prompt: "select_account" };
  if (loginHintEmail) params.login_hint = loginHintEmail;
  provider.setCustomParameters(params);

  fbAuth.signInWithPopup(provider)
    .then(res => {
      logAuthTrace("popup SUKSES");
      if (res && res.user) saveGoogleAccountHistory(res.user);
    })
    .catch(err => {
      const code = err && err.code ? err.code : "unknown";
      const msg = err && err.message ? err.message : String(err);
      logAuthTrace("popup ERROR: " + code);
      alert("Info Login Google [" + code + "]: " + msg);
    });
}

function initPanTalkApp() {
  if (isClonedOrSuspiciousApp()) showBlockedNotice();

  if (firebase.auth && firebase.auth.Auth && firebase.auth.Auth.Persistence) {
    fbAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
  }

  initGoogleIdentitySignIn(false);

  fbAuth.getRedirectResult()
    .then(res => {
      if (res && res.user) {
        logAuthTrace("getRedirectResult user=" + res.user.uid.slice(0, 6));
        saveGoogleAccountHistory(res.user);
      }
    })
    .catch(err => {
      if (err && err.code) {
        logAuthTrace("getRedirectResult ERROR: " + err.code);
        alert("Redirect Google gagal [" + err.code + "]: " + err.message);
      }
    });

  document.getElementById("btn-google-open")?.addEventListener("click", (e) => {
    e.preventDefault();
    if (isClonedOrSuspiciousApp()) {
      logAuthTrace("btn-google-open DIBLOKIR anti-clone");
      return showBlockedNotice();
    }
    if (!document.getElementById("agree-terms")?.checked) return alert("Setujui Ketentuan Layanan terlebih dahulu.");
    logAuthTrace("klik btn-google-open");
    document.getElementById("google-loading-modal")?.classList.remove("hidden");
    setTimeout(() => {
      document.getElementById("google-loading-modal")?.classList.add("hidden");
      renderInAppGoogleSheet();
      // Buka sheet lebih dulu agar tombol resmi Google ter-render dengan ukuran benar
      document.getElementById("inapp-google-sheet")?.classList.remove("hidden");
      initGoogleIdentitySignIn(true);
    }, 600);
  });

  document.getElementById("btn-close-google-sheet")?.addEventListener("click", (e) => {
    e.preventDefault();
    document.getElementById("inapp-google-sheet")?.classList.add("hidden");
  });

  document.getElementById("btn-google-new-account")?.addEventListener("click", (e) => {
    e.preventDefault();
    logAuthTrace("klik btn-google-new-account");
    document.getElementById("inapp-google-sheet")?.classList.add("hidden");
    triggerGoogleSignIn();
  });

  document.getElementById("btn-facebook-login")?.addEventListener("click", () => {
    const provider = new firebase.auth.FacebookAuthProvider();
    fbAuth.signInWithPopup(provider).catch(err => alert(err.message));
  });

  document.getElementById("btn-show-phone")?.addEventListener("click", () => {
    document.getElementById("login-methods-box")?.classList.add("hidden");
    document.getElementById("phone-login-box")?.classList.remove("hidden");
    if (!recaptchaVerifier) {
      recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", { size: "invisible" });
    }
  });
  document.getElementById("btn-back-login")?.addEventListener("click", () => {
    document.getElementById("phone-login-box")?.classList.add("hidden");
    document.getElementById("login-methods-box")?.classList.remove("hidden");
  });
  document.getElementById("btn-send-otp")?.addEventListener("click", () => {
    const code = document.getElementById("country-code")?.value || "+62";
    let num = (document.getElementById("phone-number")?.value || "").trim().replace(/[^0-9]/g, "");
    if (!num) return alert("Masukkan nomor telepon terlebih dahulu.");
    if (num.startsWith("0")) num = num.substring(1);
    if (!recaptchaVerifier) {
      recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", { size: "invisible" });
    }
    fbAuth.signInWithPhoneNumber(code + num, recaptchaVerifier).then(res => {
      confirmationResult = res;
      document.getElementById("otp-verify-group")?.classList.remove("hidden");
    }).catch(e => alert(e.message));
  });
  document.getElementById("btn-verify-otp")?.addEventListener("click", () => {
    const otp = (document.getElementById("otp-code")?.value || "").trim();
    if (!otp) return alert("Masukkan kode OTP terlebih dahulu.");
    confirmationResult?.confirm(otp).catch(e => alert(e.message));
  });

  document.querySelectorAll(".srv-btn").forEach(btn => btn.onclick = () => applyLanguage(btn.dataset.lang));
  document.querySelectorAll(".gender-btn").forEach(btn => btn.onclick = () => {
    document.querySelectorAll(".gender-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    selectedGender = btn.dataset.gender;
  });

  document.getElementById("avatar-file")?.addEventListener("change", (e) => {
    readImage(e.target.files[0], (d) => {
      selectedAvatarData = d;
      const el = document.getElementById("preview-avatar");
      if (el) el.src = d;
    });
  });
  document.getElementById("create-room-photo-input")?.addEventListener("change", (e) => {
    readImage(e.target.files[0], (d) => {
      createRoomPhotoData = d;
      const el = document.getElementById("create-room-preview-photo");
      if (el) el.src = d;
    });
  });
  document.getElementById("edit-avatar-file")?.addEventListener("change", (e) => {
    readImage(e.target.files[0], (d) => {
      editAvatarData = d;
      const el = document.getElementById("edit-preview-avatar");
      if (el) el.src = d;
    });
  });

  document.getElementById("btn-save-profile")?.addEventListener("click", async () => {
    const user = fbAuth.currentUser;
    if (!user) return;
    const nickname = (document.getElementById("input-nickname")?.value || "").trim();
    if (!nickname) return alert("Nama panggilan wajib diisi.");
    try {
      const deviceId = await bindDeviceToUser(user.uid);
      const shortId = Math.floor(100000 + Math.random() * 900000);
      const profileData = {
        uid: user.uid, pantalkId: shortId, nickname, username: nickname, gender: selectedGender,
        dob: `${dobState.year}-${String(dobState.month+1).padStart(2,"0")}-${String(dobState.day).padStart(2,"0")}`,
        avatar: selectedAvatarData, diamonds: 0, deviceId, createdAt: Date.now()
      };
      await fbDb.ref("users/" + user.uid).set(profileData);
      enterLobby(profileData);
    } catch (err) {
      alert("Gagal menyimpan profil: " + err.message);
    }
  });

  document.getElementById("btn-open-checkin")?.addEventListener("click", () => {
    renderCheckinGrid();
    document.getElementById("checkin-modal")?.classList.remove("hidden");
  });

  // TAB ATAS BERANDA: Ikuti | Populer | Terkini (di-scope agar tidak bentrok dengan Moment)
  document.querySelectorAll("#header-home-group .top-tab-item").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll("#header-home-group .top-tab-item").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentLobbyCategory = btn.dataset.cat;
      const isPop = currentLobbyCategory === "popular";
      document.getElementById("popular-only-header")?.classList.toggle("hidden", !isPop);
      document.getElementById("social-star-section")?.classList.toggle("hidden", !isPop);
      document.getElementById("room-list-grid-extra")?.classList.toggle("hidden", !isPop);
      renderLobbyRooms();
    };
  });

  // PENCARIAN ROOM
  document.getElementById("btn-toggle-search")?.addEventListener("click", () => {
    document.getElementById("lobby-search-bar")?.classList.toggle("hidden");
  });
  document.getElementById("input-search-room")?.addEventListener("input", (e) => {
    lobbySearchQuery = e.target.value.trim().toLowerCase();
    renderLobbyRooms();
  });

  document.getElementById("btn-open-create-room")?.addEventListener("click", () => {
    document.getElementById("create-room-modal")?.classList.remove("hidden");
  });
  document.getElementById("btn-cancel-create-room")?.addEventListener("click", () => {
    document.getElementById("create-room-modal")?.classList.add("hidden");
  });
  document.getElementById("btn-confirm-create-room")?.addEventListener("click", async () => {
    const user = fbAuth.currentUser;
    if (!user || !activeUserProfile) return;
    const title = (document.getElementById("input-room-title")?.value || "").trim() || `Room ${activeUserProfile.nickname}`;
    const region = document.getElementById("input-room-region")?.value || "ID";
    const roomId = "room-" + (activeUserProfile.pantalkId || user.uid.substring(0, 6));
    const roomInfo = {
      roomId, title, region, ownerUid: user.uid, ownerId: activeUserProfile.pantalkId,
      ownerName: activeUserProfile.nickname, ownerGender: activeUserProfile.gender || "male",
      photo: createRoomPhotoData || "assets/logo-pantalk.jpg", pushScore: 100, listenerCount: 1, updatedAt: Date.now()
    };
    try {
      await fbDb.ref("rooms/" + roomId + "/info").set(roomInfo);
      window.saveRecentRoom(roomInfo);
      document.getElementById("create-room-modal")?.classList.add("hidden");
      window.joinVoiceRoom(roomId, title, roomInfo.photo, user.uid, activeUserProfile.pantalkId);
    } catch (err) {
      alert("Gagal membuat room: " + err.message);
    }
  });

  document.getElementById("btn-cancel-edit-profile")?.addEventListener("click", () => {
    document.getElementById("edit-profile-modal")?.classList.add("hidden");
  });
  document.getElementById("btn-confirm-edit-profile")?.addEventListener("click", async () => {
    const user = fbAuth.currentUser;
    const newName = (document.getElementById("edit-input-nickname")?.value || "").trim();
    if (!user || !newName || !activeUserProfile) return;
    try {
      const updates = { nickname: newName, username: newName };
      if (editAvatarData) updates.avatar = editAvatarData;
      await fbDb.ref("users/" + user.uid).update(updates);
      Object.assign(activeUserProfile, updates);
      enterLobby(activeUserProfile);
      document.getElementById("edit-profile-modal")?.classList.add("hidden");
    } catch (err) {
      alert("Gagal memperbarui profil: " + err.message);
    }
  });

  document.getElementById("btn-logout")?.addEventListener("click", () => {
    clearAuthTrace();
    stopAllUserListeners();
    fbAuth.signOut();
  });

  fbAuth.onAuthStateChanged(async (user) => {
    logAuthTrace("onAuthStateChanged user=" + (user ? user.uid.slice(0, 6) : "null"));
    if (!user) {
      stopAllUserListeners();
      activeUserProfile = null;
      showLastAuthTraceIfAny();
      return switchScreen("auth-screen");
    }
    try {
      if (!(await validateSingleDevicePolicy(user.uid))) {
        logAuthTrace("DITOLAK: validateSingleDevicePolicy=false");
        stopAllUserListeners();
        await fbAuth.signOut();
        switchScreen("auth-screen");
        return showBlockedNotice();
      }
      hideBlockedNotice();
      if (user.email) saveGoogleAccountHistory(user);
      const snap = await fbDb.ref("users/" + user.uid).once("value");
      if (snap.exists() && (snap.val().nickname || snap.val().username)) {
        await bindDeviceToUser(user.uid);
        return enterLobby(snap.val());
      }
      clearAuthTrace();
      const nickInput = document.getElementById("input-nickname");
      if (nickInput) nickInput.value = user.displayName || "";
      if (user.photoURL) {
        selectedAvatarData = user.photoURL;
        const prev = document.getElementById("preview-avatar");
        if (prev) prev.src = user.photoURL;
      }
      renderDobWheels();
      switchScreen("onboarding-screen");
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      logAuthTrace("onAuthStateChanged ERROR: " + (err && err.code ? err.code : msg));
      console.error("Auth check error:", err);
      alert("Gagal memuat data akun: " + msg);
    }
  });

  renderDobWheels();
  detectRegionByIP();
}

// ========================================================
// NAVIGASI TAB & HEADER DINAMIS (Beranda | Moment | Message | Profil)
// ========================================================
window.switchLobbyTab = function(tabName) {
  ["rooms","moment","message","profile"].forEach(t => {
    document.getElementById("tab-" + t)?.classList.toggle("hidden", t !== tabName);
    document.getElementById("nav-btn-" + t)?.classList.toggle("active", t === tabName);
  });

  const topHeader = document.getElementById("lobby-top-header");
  const gHome = document.getElementById("header-home-group");
  const gMoment = document.getElementById("header-moment-group");
  const gMsg = document.getElementById("header-message-group");
  const searchBar = document.getElementById("lobby-search-bar");
  const fabCheckin = document.getElementById("btn-open-checkin");

  if (topHeader) {
    topHeader.classList.toggle("hidden", tabName === "profile");
    topHeader.style.display = tabName === "profile" ? "none" : "";
  }
  if (gHome) gHome.classList.toggle("hidden", tabName !== "rooms");
  if (gMoment) gMoment.classList.toggle("hidden", tabName !== "moment");
  if (gMsg) gMsg.classList.toggle("hidden", tabName !== "message");
  if (searchBar && tabName !== "rooms") searchBar.classList.add("hidden");
  if (fabCheckin) fabCheckin.classList.toggle("hidden", tabName !== "rooms");
};

window.switchMomentTab = function(cat, btn) {
  document.querySelectorAll("#header-moment-group .top-tab-item").forEach(b => b.classList.remove("active"));
  btn?.classList.add("active");
  document.getElementById("moment-pane-popular")?.classList.toggle("hidden", cat !== "popular");
  document.getElementById("moment-pane-follow")?.classList.toggle("hidden", cat !== "follow");
};

window.openMyPersonalRoom = function() {
  if (!activeUserProfile) return;
  const roomId = "room-" + (activeUserProfile.pantalkId || "100001");
  const info = {
    roomId,
    title: `Room ${activeUserProfile.nickname}`,
    photo: activeUserProfile.avatar || "assets/logo-pantalk.jpg",
    ownerUid: activeUserProfile.uid,
    ownerId: activeUserProfile.pantalkId,
    ownerName: activeUserProfile.nickname,
    ownerGender: activeUserProfile.gender || "male",
    region: "ID"
  };
  window.saveRecentRoom(info);
  window.joinVoiceRoom(info.roomId, info.title, info.photo, info.ownerUid, info.ownerId);
};

window.openEditProfileModal = function() {
  if (!activeUserProfile) return;
  editAvatarData = null;
  const prev = document.getElementById("edit-preview-avatar");
  if (prev) prev.src = activeUserProfile.avatar || "assets/logo-pantalk.jpg";
  const inp = document.getElementById("edit-input-nickname");
  if (inp) inp.value = activeUserProfile.nickname || "";
  document.getElementById("edit-profile-modal")?.classList.remove("hidden");
};

window.openRankingModal = function(type) {
  const titles = { contribution: "🏆 Peringkat Kontribusi", charm: "💖 Peringkat Pesona", game: "🎮 Peringkat Ruang" };
  const titleEl = document.getElementById("ranking-modal-title");
  if (titleEl) titleEl.textContent = titles[type] || titles.contribution;
  const rows = document.getElementById("ranking-list-rows");
  if (rows) {
    rows.innerHTML = "";
    for (let i = 4; i <= 15; i++) {
      rows.innerHTML += `<div style="padding:7px 4px;border-bottom:1px solid rgba(255,255,255,0.08);">#${i} — User PanTalk ${i}</div>`;
    }
  }
  document.getElementById("ranking-modal")?.classList.remove("hidden");
};

window.closeAllSheets = function() {
  ["gift-drawer","game-drawer","extra-box-drawer","room-settings-modal","room-share-modal","seat-action-modal"].forEach(id => {
    document.getElementById(id)?.classList.add("hidden");
  });
};

function buildRoomCardV8(info, topLabel = "") {
  const card = document.createElement("div");
  card.className = "room-card-v8";
  const flag = REGION_FLAGS[info.region] || "🇮🇩";
  const isFemale = info.ownerGender === "female";
  const safePhoto = String(info.photo || "assets/theme-default.jpg").replace(/'/g, "%27");
  card.innerHTML = `
    <div class="room-cover-v8" style="background-image:url('${safePhoto}')">
      ${topLabel ? `<span class="room-top-badge-v8">${escapeHtml(topLabel)}</span>` : ""}
      <span class="room-count-badge-v8">ılı ${Number(info.listenerCount || 0)}</span>
      <div class="room-bottom-overlay-v8">
        <span>${flag}</span>
        <span>${escapeHtml(info.title || "Room")}</span>
      </div>
    </div>
    <div class="room-host-row-v8">
      <span class="gender-dot-v8 ${isFemale ? "female" : "male"}">${isFemale ? "♀" : "♂"}</span>
      <span>${escapeHtml(info.ownerName || "Host")}</span>
    </div>
  `;
  card.onclick = () => {
    window.saveRecentRoom(info);
    window.joinVoiceRoom(info.roomId, info.title, info.photo, info.ownerUid, info.ownerId);
  };
  return card;
}

function renderLobbyRooms() {
  const grid = document.getElementById("room-list-grid");
  const extra = document.getElementById("room-list-grid-extra");
  if (!grid) return;

  grid.innerHTML = "";
  if (extra) extra.innerHTML = "";

  if (currentLobbyCategory === "recent") {
    const recent = getRecentRooms().filter(r => !lobbySearchQuery || (r.title || "").toLowerCase().includes(lobbySearchQuery) || String(r.ownerId || "").includes(lobbySearchQuery));
    if (!recent.length) {
      grid.innerHTML = `<div style="grid-column:span 2;text-align:center;color:#94a3b8;padding:30px 10px;font-size:13px;">Belum ada riwayat ruangan yang dikunjungi.</div>`;
      return;
    }
    recent.forEach(r => grid.appendChild(buildRoomCardV8(r)));
    return;
  }

  if (currentLobbyCategory === "follow") {
    const followed = getFollowedRooms().filter(r => !lobbySearchQuery || (r.title || "").toLowerCase().includes(lobbySearchQuery) || String(r.ownerId || "").includes(lobbySearchQuery));
    if (!followed.length) {
      grid.innerHTML = `<div style="grid-column:span 2;text-align:center;color:#94a3b8;padding:30px 10px;font-size:13px;">Belum ada ruangan yang kamu ikuti. Tekan ikon 💗 di dalam room untuk mengikuti.</div>`;
      return;
    }
    followed.forEach(r => grid.appendChild(buildRoomCardV8(r)));
    return;
  }

  const baseList = cachedLobbyRooms.length
    ? cachedLobbyRooms
    : [
        { roomId: "official-party-01", title: "PanTalk Official Party", region: "ID", ownerName: "PanTalk System", ownerGender: "male", photo: "assets/theme-default.jpg", ownerUid: "system", ownerId: "100001", pushScore: 999999, listenerCount: 25 }
      ];

  const filtered = baseList
    .filter(r => !lobbySearchQuery || (r.title || "").toLowerCase().includes(lobbySearchQuery) || String(r.ownerId || "").includes(lobbySearchQuery))
    .sort((a, b) => b.pushScore - a.pushScore);

  filtered.forEach((info, idx) => {
    const badge = idx === 0 ? "Hari Top 1" : idx === 1 ? "Hari Top 2" : idx < 4 ? `Hari Top ${idx + 1}` : "";
    if (idx < 4 || !extra) grid.appendChild(buildRoomCardV8(info, badge));
    else extra.appendChild(buildRoomCardV8(info));
  });
}

function listenToLobbyRooms() {
  if (!fbAuth.currentUser) {
    renderLobbyRooms();
    return;
  }
  stopLobbyRoomsListener();

  lobbyRoomsRef = fbDb.ref("rooms").limitToLast(40);
  lobbyRoomsHandler = (snap) => {
    const list = [
      { roomId: "official-party-01", title: "PanTalk Official Party", region: "ID", ownerName: "PanTalk System", ownerGender: "male", photo: "assets/theme-default.jpg", ownerUid: "system", ownerId: "100001", pushScore: 999999, listenerCount: 25 }
    ];
    snap.forEach((child) => {
      const info = (child.val() || {}).info;
      if (!info || info.roomId === "official-party-01") return;
      list.push({ ...info, pushScore: Number(info.pushScore || 0) });
    });
    cachedLobbyRooms = list;
    renderLobbyRooms();
  };
  lobbyRoomsRef.on("value", lobbyRoomsHandler, (err) => {
    console.warn("Lobby rooms listener error:", err.message);
    renderLobbyRooms();
  });
}
function applyLanguage(lang) {
  currentLang = I18N[lang] ? lang : "en";
  const t = I18N[currentLang];
  document.documentElement.lang = currentLang;
  document.documentElement.dir = t.dir;
  document.querySelectorAll(".srv-btn").forEach(b => b.classList.toggle("active", b.dataset.lang === currentLang));
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setText("app-subtitle", t.subtitle);
  setText("txt-google-login", t.google);
  setText("txt-fb-login", t.fb);
  setText("txt-or", t.or);
  setText("txt-phone-login", t.phone);
  setText("txt-google-loading", t.googleLoading);
  setText("txt-sheet-title", t.sheetTitle);
  setText("txt-sheet-sub", t.sheetSub);
  setText("txt-use-another", t.useAnother);
  setText("txt-sheet-footer", t.sheetFooter);
  setText("btn-send-otp", t.sendOtp);
  setText("btn-verify-otp", t.verifyOtp);
  setText("btn-back-login", t.backLogin);
  setText("txt-terms", t.terms);
  setText("txt-setup-profile", t.setupProfile);
  setText("txt-change-photo", t.changePhoto);
  setText("txt-nickname-lbl", t.nicknameLbl);
  setText("txt-gender-lbl", t.genderLbl);
  setText("txt-dob-lbl", t.dobLbl);
  setText("btn-save-profile", t.saveProfile);
  setText("lobby-welcome-msg", t.welcome);
  renderDobWheels();
}

function detectRegionByIP() {
  const lang = (navigator.language || "id").toLowerCase();
  applyLanguage(lang.startsWith("ar") ? "ar" : (lang.startsWith("en") ? "en" : "id"));
}

function renderDobWheels() {
  const d = document.getElementById("wheel-day"), m = document.getElementById("wheel-month"), y = document.getElementById("wheel-year");
  if (!d || !m || !y) return;
  const maxD = new Date(dobState.year, dobState.month + 1, 0).getDate();
  if (dobState.day > maxD) dobState.day = maxD;
  const build = (el, items, val, cb) => {
    el.innerHTML = "";
    items.forEach((it, idx) => {
      const div = document.createElement("div");
      div.className = "wheel-item" + (it.v === val ? " selected" : "");
      div.textContent = it.l;
      div.onclick = () => el.scrollTo({ top: idx * 40, behavior: "smooth" });
      el.appendChild(div);
    });
    el.scrollTop = Math.max(0, items.findIndex(i => i.v === val)) * 40;
    let t;
    el.onscroll = () => { clearTimeout(t); t = setTimeout(() => { const i = Math.max(0, Math.min(items.length-1, Math.round(el.scrollTop/40))); cb(items[i].v); }, 80); };
  };
  build(d, Array.from({length:maxD},(_,i)=>({v:i+1,l:String(i+1)})), dobState.day, v => { dobState.day=v; updateDobPreview(); });
  build(m, I18N[currentLang].months.map((n,i)=>({v:i,l:n})), dobState.month, v => { dobState.month=v; renderDobWheels(); });
  const ys=[]; for(let i=1950;i<=2026;i++) ys.push({v:i,l:String(i)});
  build(y, ys, dobState.year, v => { dobState.year=v; renderDobWheels(); });
  updateDobPreview();
}
function updateDobPreview() {
  const p = document.getElementById("dob-preview-text");
  if (p) p.textContent = `${dobState.day} ${I18N[currentLang].months[dobState.month]} ${dobState.year}`;
}

function switchScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.add("hidden"));
  document.getElementById(id)?.classList.remove("hidden");
}

function enterLobby(p) {
  clearAuthTrace();
  activeUserProfile = p;
  const uid = p.uid || fbAuth.currentUser?.uid;
  const name = p.nickname || p.username || "User";
  const avatar = p.avatar || "assets/logo-pantalk.jpg";

  if (typeof userProfile !== "undefined" && userProfile) {
    userProfile.uid = uid || "";
    userProfile.name = name;
    userProfile.diamonds = Number(p.diamonds || 0);
  }

  const lobbyAvatar = document.getElementById("lobby-avatar");
  if (lobbyAvatar) lobbyAvatar.src = avatar;
  const lobbyName = document.getElementById("lobby-name");
  if (lobbyName) lobbyName.textContent = name;
  const lobbyMeta = document.getElementById("lobby-meta");
  if (lobbyMeta) lobbyMeta.textContent = `ID: ${p.pantalkId || "100001"}`;

  const profileAvatar = document.getElementById("profile-page-avatar");
  if (profileAvatar) profileAvatar.src = avatar;
  const profileName = document.getElementById("profile-page-name");
  if (profileName) profileName.textContent = name;
  const profileId = document.getElementById("profile-page-id");
  if (profileId) profileId.textContent = `ID: ${p.pantalkId || "100001"}`;

  listenActiveUserWallet(uid);
  listenToLobbyRooms();
  window.switchLobbyTab("rooms");
  switchScreen("screen-main");
  renderCheckinGrid();
  const state = getCheckinState();
  if (state.lastDate !== getTodayKey()) {
    document.getElementById("checkin-modal")?.classList.remove("hidden");
  }
}

// ========================================================
// CHECK-IN HARIAN (Tanpa hadiah koin sementara)
// ========================================================
function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function getYesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function getCheckinState() {
  try {
    const raw = JSON.parse(localStorage.getItem("pantalk_checkin_state") || '{"streak":0,"lastDate":""}');
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    if (raw.lastDate && raw.lastDate !== today && raw.lastDate !== yesterday) {
      return { streak: 0, lastDate: raw.lastDate };
    }
    return raw;
  } catch { return { streak: 0, lastDate: "" }; }
}

function renderCheckinGrid() {
  const grid = document.getElementById("checkin-days-grid");
  const streakTxt = document.getElementById("checkin-streak-text");
  const btn = document.getElementById("btn-claim-checkin");
  if (!grid) return;

  const state = getCheckinState();
  const today = getTodayKey();
  const alreadyClaimed = state.lastDate === today;
  const currentDayIndex = alreadyClaimed ? Math.max(0, state.streak - 1) : state.streak % 7;

  if (streakTxt) streakTxt.textContent = `Sudah check-in ${state.streak} hari`;
  grid.innerHTML = Array.from({ length: 7 }, (_, idx) => {
    const isClaimed = alreadyClaimed ? idx < state.streak : idx < (state.streak % 7);
    const isToday = !alreadyClaimed && idx === currentDayIndex;
    return `
      <div class="ci-v9-box ${idx === 6 ? "day-7" : ""} ${isClaimed ? "claimed" : ""} ${isToday ? "active-today" : ""}">
        <span class="ci-v9-day">${idx + 1}</span>
        ${isClaimed ? `<span class="ci-v9-check">✓</span>` : `<span class="ci-v9-val">-</span>`}
      </div>
    `;
  }).join("");

  if (btn) {
    btn.disabled = alreadyClaimed;
    btn.textContent = alreadyClaimed ? "Sudah check-in" : `Check-in Hari ${currentDayIndex + 1}`;
    btn.onclick = () => {
      if (alreadyClaimed || !activeUserProfile || !fbAuth.currentUser) return;
      const newStreak = (state.streak % 7) + 1;
      localStorage.setItem("pantalk_checkin_state", JSON.stringify({ streak: newStreak, lastDate: today }));
      renderCheckinGrid();

      const amtEl = document.getElementById("checkin-popup-amount");
      if (amtEl) amtEl.textContent = `Hari ${currentDayIndex + 1}`;
      document.getElementById("checkin-success-popup")?.classList.remove("hidden");
    };
  }
}

// ========================================================
// DOMPET (Koin, Payment & Exchange dikosongkan sementara)
// ========================================================
function getWalletLogs(key) {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
}
window.addWalletExpense = function() {};
window.addWalletIncome = function() {};

window.openWalletModal = function(tab = "diamond") {
  if (!activeUserProfile) return;
  const diaEl = document.getElementById("wallet-diamond-balance");
  if (diaEl) diaEl.textContent = Number(activeUserProfile.diamonds || 0).toLocaleString("id-ID");
  switchWalletTab(tab);
  document.getElementById("wallet-modal")?.classList.remove("hidden");
};
window.switchWalletTab = function(tab) {
  document.getElementById("wtab-koin")?.classList.toggle("active", tab === "koin");
  document.getElementById("wtab-diamond")?.classList.toggle("active", tab === "diamond");
  document.getElementById("wallet-pane-koin")?.classList.toggle("hidden", tab !== "koin");
  document.getElementById("wallet-pane-diamond")?.classList.toggle("hidden", tab !== "diamond");
};
window.executeDiamondExchange = function() {
  alert("Sistem koin belum diaktifkan.");
};

window.openWalletDetailModal = function(tab = "payment") {
  switchDetailTab(tab);
  document.getElementById("wallet-detail-modal")?.classList.remove("hidden");
};
window.switchDetailTab = function(tab) {
  ["payment","expense","income"].forEach(t => document.getElementById("dtab-" + t)?.classList.toggle("active", t === tab));
  const box = document.getElementById("wallet-detail-content");
  if (!box) return;
  if (tab === "payment") {
    box.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:20px;font-size:12px;">Belum ada paket tersedia.</div>`;
    return;
  }
  const logs = getWalletLogs(tab === "expense" ? "pantalk_wallet_expense" : "pantalk_wallet_income");
  box.innerHTML = logs.length
    ? logs.map(l => `<div class="detail-row-item"><span>${escapeHtml(l.label)}<br><small style="color:#94a3b8">${escapeHtml(l.time)}</small></span><strong>${Number(l.amount).toLocaleString("id-ID")}</strong></div>`).join("")
    : `<div style="text-align:center;color:#94a3b8;padding:20px;font-size:12px;">Belum ada riwayat.</div>`;
};

// ========================================================
// PESAN BACA-SAJA: PESAN SISTEM & OFFICIAL PANTALK (TANPA BALAS)
// ========================================================
function getStoredMessages(key, allowedTypes) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter(item => item && allowedTypes.includes(item.type));
  } catch {
    return [];
  }
}

window.addSystemNotification = function(type, title, text) {
  if (!SYSTEM_NOTIF_TYPES.includes(type)) return false;
  const list = getStoredMessages("pantalk_system_messages", SYSTEM_NOTIF_TYPES);
  list.unshift({
    type,
    title: String(title || SYSTEM_TYPE_LABELS[type]),
    text: String(text || ""),
    time: new Date().toLocaleString("id-ID")
  });
  localStorage.setItem("pantalk_system_messages", JSON.stringify(list.slice(0, 50)));
  return true;
};

window.addOfficialUpdate = function(title, text) {
  const list = getStoredMessages("pantalk_official_updates", OFFICIAL_MSG_TYPES);
  list.unshift({
    type: "update",
    title: String(title || "Update PanTalk"),
    text: String(text || ""),
    time: new Date().toLocaleString("id-ID")
  });
  localStorage.setItem("pantalk_official_updates", JSON.stringify(list.slice(0, 50)));
  return true;
};

function renderReadOnlyInboxModal(title, items, typeLabels, emptyText, readonlyNote) {
  const titleEl = document.getElementById("inbox-detail-title");
  const listEl = document.getElementById("inbox-detail-list");
  const noteEl = document.getElementById("inbox-detail-readonly-note");
  if (!listEl) return;

  if (titleEl) titleEl.textContent = title;
  if (noteEl) noteEl.textContent = readonlyNote;

  if (!items.length) {
    listEl.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:28px 12px;font-size:13px;line-height:1.5;">${escapeHtml(emptyText)}</div>`;
  } else {
    listEl.innerHTML = items.map(item => `
      <div style="background:rgba(30,41,59,0.85);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
          <span style="font-size:11px;font-weight:700;color:#38bdf8;">${escapeHtml(typeLabels[item.type] || "Info")}</span>
          <small style="font-size:11px;color:#64748b;">${escapeHtml(item.time || "")}</small>
        </div>
        <strong style="display:block;font-size:14px;color:#f8fafc;margin-bottom:3px;">${escapeHtml(item.title || "")}</strong>
        <p style="font-size:13px;color:#cbd5e1;margin:0;line-height:1.45;">${escapeHtml(item.text || "")}</p>
      </div>
    `).join("");
  }

  document.getElementById("inbox-detail-modal")?.classList.remove("hidden");
}

window.openSystemMessageView = function() {
  const items = getStoredMessages("pantalk_system_messages", SYSTEM_NOTIF_TYPES);
  renderReadOnlyInboxModal(
    "Pesan Sistem",
    items,
    SYSTEM_TYPE_LABELS,
    "Belum ada notifikasi sistem (Naik Level, VIP, Event, SVIP, Koin Top Up masuk, atau Bonus koin Pengguna baru).",
    "Pesan sistem tidak dapat dibalas."
  );
};

window.openOfficialMessageView = function() {
  const items = getStoredMessages("pantalk_official_updates", OFFICIAL_MSG_TYPES);
  renderReadOnlyInboxModal(
    "Official PanTalk",
    items,
    { update: "Update Resmi" },
    "Belum ada pesan resmi terbaru mengenai fitur atau update PanTalk.",
    "Pesan resmi Official PanTalk tidak dapat dibalas."
  );
};

window.openSimplePageModal = function(title, body) {
  renderReadOnlyInboxModal(
    title,
    [{ type: "update", title, text: body, time: "" }],
    { update: "Info" },
    "",
    "Pesan ini hanya dapat dibaca."
  );
};

window.openLevelModal = function() {
  document.getElementById("level-modal")?.classList.remove("hidden");
};

window.openShopModal = function() {
  document.getElementById("shop-modal")?.classList.remove("hidden");
};

// Sinkronisasi tanda centang hijau pada tombol Check-In di Beranda (jika elemen badge tersedia)
setInterval(() => {
  const btn = document.getElementById("btn-claim-checkin");
  const badge = document.getElementById("fab-checkin-badge");
  if (btn && badge) {
    const claimed = /sudah/i.test(btn.textContent || "");
    badge.classList.toggle("hidden", !claimed);
  }
}, 1000);

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPanTalkApp);
else initPanTalkApp();
