const fbAuth = typeof auth !== "undefined" ? auth : firebase.auth();
const fbDb = typeof db !== "undefined" ? db : firebase.database();

const I18N = {
  id: { dir: "ltr", subtitle: "Ruang Obrolan Suara & Pesta", google: "Lanjutkan dengan Google", fb: "Lanjutkan dengan Facebook", or: "ATAU", phone: "Masuk dengan Nomor Telepon", googleLoading: "Memuat akun Google...", sheetTitle: "Pilih akun", sheetSub: "untuk melanjutkan ke PanTalk", useAnother: "Gunakan akun lain", sheetFooter: "Untuk melanjutkan, Google akan membagikan nama, alamat email, dan foto profil Anda dengan PanTalk.", sendOtp: "Kirim Kode OTP", verifyOtp: "Verifikasi & Masuk", backLogin: "← Kembali ke Pilihan Login", terms: "Saya menyetujui Ketentuan Layanan & Kebijakan Privasi", setupProfile: "Lengkapi Profil Anda", changePhoto: "Ganti Foto Profil", nicknameLbl: "Nama Panggilan", genderLbl: "Jenis Kelamin", dobLbl: "Tanggal Lahir", saveProfile: "Masuk ke PanTalk", welcome: "Ruang obrolan suara resmi", months: ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"] },
  en: { dir: "ltr", subtitle: "Voice Chat Rooms & Party", google: "Continue with Google", fb: "Continue with Facebook", or: "OR", phone: "Sign in with Phone Number", googleLoading: "Loading Google accounts...", sheetTitle: "Choose an account", sheetSub: "to continue to PanTalk", useAnother: "Use another account", sheetFooter: "To continue, Google will share your name, email address, and profile picture with PanTalk.", sendOtp: "Send OTP Code", verifyOtp: "Verify & Sign In", backLogin: "← Back to Login Options", terms: "I agree to the Terms of Service & Privacy Policy", setupProfile: "Complete Your Profile", changePhoto: "Change Profile Photo", nicknameLbl: "Nickname", genderLbl: "Gender", dobLbl: "Date of Birth", saveProfile: "Enter PanTalk", welcome: "Official voice chat room", months: ["January","February","March","April","May","June","July","August","September","October","November","December"] },
  ar: { dir: "rtl", subtitle: "غرف الدردشة الصوتية والحفلات", google: "المتابعة باستخدام Google", fb: "المتابعة باستخدام Facebook", or: "أو", phone: "تسجيل الدخول برقم الهاتف", googleLoading: "جارٍ تحميل حسابات Google...", sheetTitle: "اختيار حساب", sheetSub: "للمتابعة إلى PanTalk", useAnother: "استخدام حساب آخر", sheetFooter: "للمتابعة، ستشارك Google اسمك وعنوان بريدك الإلكتروني وصورة ملفك الشخصي مع PanTalk.", sendOtp: "إرسال رمز التحقق", verifyOtp: "تأكيد والدخول", backLogin: "→ العودة إلى خيارات الدخول", terms: "أوافق على شروط الخدمة وسياسة الخصوصية", setupProfile: "أكمل ملفك الشخصي", changePhoto: "تغيير الصورة الشخصية", nicknameLbl: "الاسم المستعار", genderLbl: "الجنس", dobLbl: "تاريخ الميلاد", saveProfile: "الدخول إلى PanTalk", welcome: "غرفة الدردشة الصوتية الرسمية", months: ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"] }
};

const NEW_USER_BONUS_COINS = 400000;
const ALLOWED_HOSTS = ["youjizz-tech.github.io", "pantalk-308da.web.app", "pantalk-308da.firebaseapp.com"];
const GOOGLE_AVATAR_COLORS = ["#8e24aa", "#d84315", "#00897b", "#1e88e5", "#c2185b"];

let currentLang = "id";
let selectedGender = "male";
let selectedAvatarData = "assets/logo-pantalk.jpg";
let createRoomPhotoData = "assets/logo-pantalk.jpg";
let editAvatarData = null;
let confirmationResult = null;
let recaptchaVerifier = null;
let dobState = { day: 1, month: 0, year: 2000 };
let activeUserProfile = null;
let currentRegionFilter = "ALL";
let currentLobbyCategory = "popular";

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
  if (isClonedOrSuspiciousApp()) return false;
  const deviceId = await getHardwareDeviceId();
  const localUid = localStorage.getItem("pantalk_bound_uid");
  if (localUid && localUid !== uid) return false;
  const snap = await fbDb.ref("deviceRegistry/" + deviceId).once("value");
  const existing = snap.val();
  return !(existing && existing.uid && existing.uid !== uid);
}

async function bindDeviceToUser(uid) {
  const deviceId = await getHardwareDeviceId();
  localStorage.setItem("pantalk_bound_uid", uid);
  const ref = fbDb.ref("deviceRegistry/" + deviceId);
  if (!(await ref.once("value")).exists()) await ref.set({ uid, boundAt: Date.now() });
  return deviceId;
}

function initPanTalkApp() {
  if (isClonedOrSuspiciousApp()) showBlockedNotice();

  document.getElementById("btn-google-open").onclick = () => {
    if (isClonedOrSuspiciousApp()) return showBlockedNotice();
    if (!document.getElementById("agree-terms").checked) return alert("Setujui Ketentuan Layanan terlebih dahulu.");
    document.getElementById("google-loading-modal").classList.remove("hidden");
    setTimeout(() => {
      document.getElementById("google-loading-modal").classList.add("hidden");
      renderInAppGoogleSheet();
      document.getElementById("inapp-google-sheet").classList.remove("hidden");
    }, 1500);
  };

  document.getElementById("btn-close-google-sheet").onclick = () => document.getElementById("inapp-google-sheet").classList.add("hidden");
  document.getElementById("btn-google-new-account").onclick = () => {
    document.getElementById("inapp-google-sheet").classList.add("hidden");
    triggerGoogleSignIn();
  };

  document.getElementById("btn-facebook-login").onclick = () => {
    const provider = new firebase.auth.FacebookAuthProvider();
    fbAuth.signInWithPopup(provider).catch(err => alert(err.message));
  };

  document.getElementById("btn-show-phone").onclick = () => {
    document.getElementById("login-methods-box").classList.add("hidden");
    document.getElementById("phone-login-box").classList.remove("hidden");
    if (!recaptchaVerifier) recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", { size: "invisible" });
  };
  document.getElementById("btn-back-login").onclick = () => {
    document.getElementById("phone-login-box").classList.add("hidden");
    document.getElementById("login-methods-box").classList.remove("hidden");
  };
  document.getElementById("btn-send-otp").onclick = () => {
    const code = document.getElementById("country-code").value;
    let num = document.getElementById("phone-number").value.trim().replace(/[^0-9]/g, "");
    if (num.startsWith("0")) num = num.substring(1);
    fbAuth.signInWithPhoneNumber(code + num, recaptchaVerifier).then(res => {
      confirmationResult = res;
      document.getElementById("otp-verify-group").classList.remove("hidden");
    }).catch(e => alert(e.message));
  };
  document.getElementById("btn-verify-otp").onclick = () => {
    confirmationResult?.confirm(document.getElementById("otp-code").value.trim()).catch(e => alert(e.message));
  };

  document.querySelectorAll(".srv-btn").forEach(btn => btn.onclick = () => applyLanguage(btn.dataset.lang));
  document.querySelectorAll(".gender-btn").forEach(btn => btn.onclick = () => {
    document.querySelectorAll(".gender-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    selectedGender = btn.dataset.gender;
  });

  document.getElementById("avatar-file").onchange = (e) => readImage(e.target.files[0], (d) => { selectedAvatarData = d; document.getElementById("preview-avatar").src = d; });
  document.getElementById("create-room-photo-input").onchange = (e) => readImage(e.target.files[0], (d) => { createRoomPhotoData = d; document.getElementById("create-room-preview-photo").src = d; });
  document.getElementById("edit-avatar-file").onchange = (e) => readImage(e.target.files[0], (d) => { editAvatarData = d; document.getElementById("edit-preview-avatar").src = d; });

  document.getElementById("btn-save-profile").onclick = async () => {
    const user = fbAuth.currentUser;
    if (!user) return;
    const nickname = document.getElementById("input-nickname").value.trim();
    if (!nickname) return alert("Nama panggilan wajib diisi.");
    const deviceId = await bindDeviceToUser(user.uid);
    const shortId = Math.floor(100000 + Math.random() * 900000);
    const profileData = {
      uid: user.uid, pantalkId: shortId, nickname, username: nickname, gender: selectedGender,
      dob: `${dobState.year}-${String(dobState.month+1).padStart(2,"0")}-${String(dobState.day).padStart(2,"0")}`,
      avatar: selectedAvatarData, coins: NEW_USER_BONUS_COINS, diamonds: 0, deviceId, createdAt: Date.now()
    };
    await fbDb.ref("users/" + user.uid).set(profileData);
    enterLobby(profileData);
  };

  document.getElementById("btn-open-checkin").onclick = () => document.getElementById("checkin-modal").classList.remove("hidden");
  document.getElementById("btn-claim-checkin").onclick = async () => {
    if (!activeUserProfile || !fbAuth.currentUser) return;
    const newCoins = Number(activeUserProfile.coins || 0) + 500;
    activeUserProfile.coins = newCoins;
    await fbDb.ref("users/" + fbAuth.currentUser.uid + "/coins").set(newCoins);
    enterLobby(activeUserProfile);
    document.getElementById("checkin-modal").classList.add("hidden");
    alert("Check-in berhasil! +500 koin.");
  };

  document.querySelectorAll(".cat-tab").forEach(btn => btn.onclick = () => {
    document.querySelectorAll(".cat-tab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentLobbyCategory = btn.dataset.cat;
    listenToLobbyRooms();
  });

  document.querySelectorAll(".region-pill").forEach(btn => btn.onclick = () => {
    document.querySelectorAll(".region-pill").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentRegionFilter = btn.dataset.region;
    listenToLobbyRooms();
  });

  document.getElementById("btn-open-create-room").onclick = () => document.getElementById("create-room-modal").classList.remove("hidden");
  document.getElementById("btn-cancel-create-room").onclick = () => document.getElementById("create-room-modal").classList.add("hidden");
  document.getElementById("btn-confirm-create-room").onclick = async () => {
    const user = fbAuth.currentUser;
    if (!user || !activeUserProfile) return;
    const title = document.getElementById("input-room-title").value.trim() || `Room ${activeUserProfile.nickname}`;
    const region = document.getElementById("input-room-region").value;
    const roomId = "room-" + (activeUserProfile.pantalkId || user.uid.substring(0, 6));
    await fbDb.ref("rooms/" + roomId + "/info").set({
      roomId, title, region, ownerUid: user.uid, ownerId: activeUserProfile.pantalkId,
      ownerName: activeUserProfile.nickname, photo: createRoomPhotoData || "assets/logo-pantalk.jpg", updatedAt: Date.now()
    });
    document.getElementById("create-room-modal").classList.add("hidden");
    window.joinVoiceRoom(roomId, title, createRoomPhotoData, user.uid, activeUserProfile.pantalkId);
  };

  document.getElementById("btn-cancel-edit-profile").onclick = () => document.getElementById("edit-profile-modal").classList.add("hidden");
  document.getElementById("btn-confirm-edit-profile").onclick = async () => {
    const user = fbAuth.currentUser;
    const newName = document.getElementById("edit-input-nickname").value.trim();
    if (!user || !newName) return;
    const updates = { nickname: newName, username: newName };
    if (editAvatarData) updates.avatar = editAvatarData;
    await fbDb.ref("users/" + user.uid).update(updates);
    Object.assign(activeUserProfile, updates);
    enterLobby(activeUserProfile);
    document.getElementById("edit-profile-modal").classList.add("hidden");
  };

  document.getElementById("btn-logout").onclick = () => fbAuth.signOut();

  fbAuth.onAuthStateChanged(async (user) => {
    if (!user) return switchScreen("auth-screen");
    if (!(await validateSingleDevicePolicy(user.uid))) {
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
    document.getElementById("input-nickname").value = user.displayName || "";
    if (user.photoURL) { selectedAvatarData = user.photoURL; document.getElementById("preview-avatar").src = user.photoURL; }
    renderDobWheels();
    switchScreen("onboarding-screen");
  });

  renderDobWheels();
  detectRegionByIP();
  listenToLobbyRooms();
}

function readImage(file, cb) {
  if (!file) return;
  const r = new FileReader();
  r.onload = (ev) => cb(ev.target.result);
  r.readAsDataURL(file);
}

window.switchLobbyTab = function(tabName) {
  ["rooms","moment","message","profile"].forEach(t => {
    document.getElementById("tab-" + t)?.classList.toggle("hidden", t !== tabName);
    document.getElementById("nav-btn-" + t)?.classList.toggle("active", t === tabName);
  });
};

window.openMyPersonalRoom = function() {
  if (!activeUserProfile) return;
  const roomId = "room-" + (activeUserProfile.pantalkId || "100001");
  window.joinVoiceRoom(roomId, `Room ${activeUserProfile.nickname}`, activeUserProfile.avatar, activeUserProfile.uid, activeUserProfile.pantalkId);
};

window.openEditProfileModal = function() {
  if (!activeUserProfile) return;
  editAvatarData = null;
  document.getElementById("edit-preview-avatar").src = activeUserProfile.avatar || "assets/logo-pantalk.jpg";
  document.getElementById("edit-input-nickname").value = activeUserProfile.nickname || "";
  document.getElementById("edit-profile-modal").classList.remove("hidden");
};

window.openRankingModal = function(type) {
  const titles = { contribution: "🏆 Peringkat Kontribusi", charm: "💖 Peringkat Pesona", game: "🎮 Peringkat Game" };
  document.getElementById("ranking-modal-title").textContent = titles[type] || titles.contribution;
  const rows = document.getElementById("ranking-list-rows");
  rows.innerHTML = "";
  for (let i = 4; i <= 15; i++) {
    rows.innerHTML += `<div style="padding:7px 4px;border-bottom:1px solid rgba(255,255,255,0.08);">#${i} — User PanTalk ${i}</div>`;
  }
  document.getElementById("ranking-modal").classList.remove("hidden");
};

window.closeAllSheets = function() {
  ["gift-drawer","game-drawer","extra-box-drawer","room-settings-modal","room-share-modal","seat-action-modal"].forEach(id => {
    document.getElementById(id)?.classList.add("hidden");
  });
};

function listenToLobbyRooms() {
  const grid = document.getElementById("room-list-grid");
  if (!grid) return;
  fbDb.ref("rooms").limitToLast(30).on("value", (snap) => {
    grid.innerHTML = "";
    const addCard = (info) => {
      const card = document.createElement("div");
      card.className = "room-card-item";
      card.innerHTML = `
        <div class="room-card-cover" style="background-image:url('${info.photo || "assets/theme-default.jpg"}')">
          <span class="room-tag-pill">${info.region || "ALL"}</span>
        </div>
        <div class="room-card-body">
          <div class="room-card-title">${info.title}</div>
          <div class="room-card-host">🏠 ${info.ownerName || "Host"}</div>
        </div>
      `;
      card.onclick = () => window.joinVoiceRoom(info.roomId, info.title, info.photo, info.ownerUid, info.ownerId);
      grid.appendChild(card);
    };

    if (currentRegionFilter === "ALL" || currentRegionFilter === "ID") {
      addCard({ roomId: "official-party-01", title: "PanTalk Official Party", region: "ID", ownerName: "PanTalk System", photo: "assets/theme-default.jpg", ownerUid: "system", ownerId: "100001" });
    }

    snap.forEach((child) => {
      const info = (child.val() || {}).info;
      if (!info || info.roomId === "official-party-01") return;
      if (currentRegionFilter !== "ALL" && info.region !== currentRegionFilter) return;
      if (currentLobbyCategory === "mine" && activeUserProfile && info.ownerUid !== activeUserProfile.uid) return;
      addCard(info);
    });
  });
}

function getSavedGoogleAccounts() { try { return JSON.parse(localStorage.getItem("pantalk_google_accounts") || "[]"); } catch { return []; } }
function saveGoogleAccountHistory(u) {
  if (!u || !u.email) return;
  const list = getSavedGoogleAccounts().filter(a => a.email !== u.email);
  list.unshift({ name: u.displayName || u.email.split("@")[0], email: u.email, photo: u.photoURL || "" });
  localStorage.setItem("pantalk_google_accounts", JSON.stringify(list.slice(0, 8)));
}
function renderInAppGoogleSheet() {
  const el = document.getElementById("saved-google-accounts");
  el.innerHTML = "";
  getSavedGoogleAccounts().forEach((acc, i) => {
    const row = document.createElement("button");
    row.type = "button"; row.className = "sheet-account-row";
    row.innerHTML = `<div class="sheet-avatar-circle" style="background:${GOOGLE_AVATAR_COLORS[i%5]}">${acc.photo ? `<img src="${acc.photo}">` : acc.name[0].toUpperCase()}</div><div><div class="sheet-acc-name">${acc.name}</div><div class="sheet-acc-email">${acc.email}</div></div>`;
    row.onclick = () => { document.getElementById("inapp-google-sheet").classList.add("hidden"); triggerGoogleSignIn(acc.email); };
    el.appendChild(row);
  });
}

function triggerGoogleSignIn(loginHintEmail = null) {
  const provider = new firebase.auth.GoogleAuthProvider();
  const params = { prompt: "select_account" };
  if (loginHintEmail) params.login_hint = loginHintEmail;
  provider.setCustomParameters(params);
  fbAuth.signInWithPopup(provider).then(res => saveGoogleAccountHistory(res.user)).catch(err => {
    if (err.code === "auth/popup-blocked") fbAuth.signInWithRedirect(provider);
    else if (err.code !== "auth/popup-closed-by-user") alert("Login Google gagal: " + err.message);
  });
}

function applyLanguage(lang) {
  currentLang = I18N[lang] ? lang : "en";
  const t = I18N[currentLang];
  document.documentElement.lang = currentLang;
  document.documentElement.dir = t.dir;
  document.querySelectorAll(".srv-btn").forEach(b => b.classList.toggle("active", b.dataset.lang === currentLang));
  document.getElementById("app-subtitle").textContent = t.subtitle;
  document.getElementById("txt-google-login").textContent = t.google;
  document.getElementById("txt-fb-login").textContent = t.fb;
  document.getElementById("txt-or").textContent = t.or;
  document.getElementById("txt-phone-login").textContent = t.phone;
  document.getElementById("lobby-welcome-msg").textContent = t.welcome;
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
  activeUserProfile = p;
  const name = p.nickname || p.username || "User";
  const coins = Number(p.coins || 0).toLocaleString("id-ID");
  const avatar = p.avatar || "assets/logo-pantalk.jpg";
  document.getElementById("lobby-avatar").src = avatar;
  document.getElementById("lobby-name").textContent = name;
  document.getElementById("lobby-meta").textContent = `ID: ${p.pantalkId || "100001"} • 🪙 ${coins}`;
  document.getElementById("profile-page-avatar").src = avatar;
  document.getElementById("profile-page-name").textContent = name;
  document.getElementById("profile-page-id").textContent = `ID: ${p.pantalkId || "100001"}`;
  document.getElementById("profile-page-gender").textContent = p.gender === "female" ? "♀ Perempuan" : "♂ Laki-laki";
  document.getElementById("profile-page-dob").textContent = `🎂 ${p.dob || "2000-01-01"}`;
  document.getElementById("profile-page-coins").textContent = coins;
  document.getElementById("profile-page-diamonds").textContent = Number(p.diamonds || 0).toLocaleString("id-ID");
  switchScreen("screen-main");
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPanTalkApp);
else initPanTalkApp();
