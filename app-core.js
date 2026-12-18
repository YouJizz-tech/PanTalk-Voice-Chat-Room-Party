const fbAuth = typeof auth !== "undefined" ? auth : firebase.auth();
const fbDb = typeof db !== "undefined" ? db : firebase.database();

// ========================================================
// UBAH NOMINAL KOIN CHECK-IN HARIAN DI BARIS INI (Hari 1 s.d. 7)
// ========================================================
const CHECKIN_REWARDS = [5000000, 3500000, 3500000, 4000000, 6000000, 7500000, 10000000];

const I18N = {
  id: { dir: "ltr", subtitle: "Ruang Obrolan Suara & Pesta", google: "Lanjutkan dengan Google", fb: "Lanjutkan dengan Facebook", or: "ATAU", phone: "Masuk dengan Nomor Telepon", googleLoading: "Memuat akun Google...", sheetTitle: "Pilih akun", sheetSub: "untuk melanjutkan ke PanTalk", useAnother: "Gunakan akun lain", sheetFooter: "Untuk melanjutkan, Google akan membagikan nama, alamat email, dan foto profil Anda dengan PanTalk.", sendOtp: "Kirim Kode OTP", verifyOtp: "Verifikasi & Masuk", backLogin: "← Kembali ke Pilihan Login", terms: "Saya menyetujui Ketentuan Layanan & Kebijakan Privasi", setupProfile: "Lengkapi Profil Anda", changePhoto: "Ganti Foto Profil", nicknameLbl: "Nama Panggilan", genderLbl: "Jenis Kelamin", dobLbl: "Tanggal Lahir", saveProfile: "Masuk ke PanTalk", welcome: "Ruang obrolan suara resmi", months: ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"] },
  en: { dir: "ltr", subtitle: "Voice Chat Rooms & Party", google: "Continue with Google", fb: "Continue with Facebook", or: "OR", phone: "Sign in with Phone Number", googleLoading: "Loading Google accounts...", sheetTitle: "Choose an account", sheetSub: "to continue to PanTalk", useAnother: "Use another account", sheetFooter: "To continue, Google will share your name, email address, and profile picture with PanTalk.", sendOtp: "Send OTP Code", verifyOtp: "Verify & Sign In", backLogin: "← Back to Login Options", terms: "I agree to the Terms of Service & Privacy Policy", setupProfile: "Complete Your Profile", changePhoto: "Change Profile Photo", nicknameLbl: "Nickname", genderLbl: "Gender", dobLbl: "Date of Birth", saveProfile: "Enter PanTalk", welcome: "Official voice chat room", months: ["January","February","March","April","May","June","July","August","September","October","November","December"] },
  ar: { dir: "rtl", subtitle: "غرف الدردشة الصوتية والحفلات", google: "المتابعة باستخدام Google", fb: "المتابعة باستخدام Facebook", or: "أو", phone: "تسجيل الدخول برقم الهاتف", googleLoading: "جارٍ تحميل حسابات Google...", sheetTitle: "اختيار حساب", sheetSub: "للمتابعة إلى PanTalk", useAnother: "استخدام حساب آخر", sheetFooter: "للمتابعة، ستشارك Google اسمك وعنوان بريدك الإلكتروني وصورة ملفك الشخصي مع PanTalk.", sendOtp: "إرسال رمز التحقق", verifyOtp: "تأكيد والدخول", backLogin: "→ العودة إلى خيارات الدخول", terms: "أوافق على شروط الخدمة وسياسة الخصوصية", setupProfile: "أكمل ملفك الشخصي", changePhoto: "تغيير الصورة الشخصية", nicknameLbl: "الاسم المستعار", genderLbl: "الجنس", dobLbl: "تاريخ الميلاد", saveProfile: "الدخول إلى PanTalk", welcome: "غرفة الدردشة الصوتية الرسمية", months: ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"] }
};

const NEW_USER_BONUS_COINS = 400000;
const ALLOWED_HOSTS = ["youjizz-tech.github.io", "pantalk-308da.web.app", "pantalk-308da.firebaseapp.com"];
const GOOGLE_AVATAR_COLORS = ["#8e24aa", "#d84315", "#00897b", "#1e88e5", "#c2185b"];
const REGION_FLAGS = { ID:"🇮🇩", MY:"🇲🇾", TW:"🇹🇼", HK:"🇭🇰", VN:"🇻🇳", IN:"🇮🇳", BD:"🇧🇩", PK:"🇵🇰", AR:"🇸🇦", ALL:"🌐" };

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

  document.getElementById("btn-open-checkin")?.addEventListener("click", () => {
    renderCheckinGrid();
    document.getElementById("checkin-modal")?.classList.remove("hidden");
  });

  // TAB ATAS V8: Ikuti | Populer | Terkini
  document.querySelectorAll(".top-tab-item").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll(".top-tab-item").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentLobbyCategory = btn.dataset.cat;
      const isPop = currentLobbyCategory === "popular";
      document.getElementById("popular-only-header")?.classList.toggle("hidden", !isPop);
      document.getElementById("social-star-section")?.classList.toggle("hidden", !isPop);
      document.getElementById("room-list-grid-extra")?.classList.toggle("hidden", !isPop);
      listenToLobbyRooms();
    };
  });

  // PENCARIAN ROOM
  document.getElementById("btn-toggle-search")?.addEventListener("click", () => {
    document.getElementById("lobby-search-bar")?.classList.toggle("hidden");
  });
  document.getElementById("input-search-room")?.addEventListener("input", (e) => {
    lobbySearchQuery = e.target.value.trim().toLowerCase();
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
    const roomInfo = {
      roomId, title, region, ownerUid: user.uid, ownerId: activeUserProfile.pantalkId,
      ownerName: activeUserProfile.nickname, ownerGender: activeUserProfile.gender || "male",
      photo: createRoomPhotoData || "assets/logo-pantalk.jpg", pushScore: 100, listenerCount: 1, updatedAt: Date.now()
    };
    await fbDb.ref("rooms/" + roomId + "/info").set(roomInfo);
    window.saveRecentRoom(roomInfo);
    document.getElementById("create-room-modal").classList.add("hidden");
    window.joinVoiceRoom(roomId, title, roomInfo.photo, user.uid, activeUserProfile.pantalkId);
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
  document.getElementById("edit-preview-avatar").src = activeUserProfile.avatar || "assets/logo-pantalk.jpg";
  document.getElementById("edit-input-nickname").value = activeUserProfile.nickname || "";
  document.getElementById("edit-profile-modal").classList.remove("hidden");
};

window.openRankingModal = function(type) {
  const titles = { contribution: "🏆 Peringkat Kontribusi", charm: "💖 Peringkat Pesona", game: "🎮 Peringkat Ruang" };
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

function buildRoomCardV8(info, topLabel = "") {
  const card = document.createElement("div");
  card.className = "room-card-v8";
  const flag = REGION_FLAGS[info.region] || "🇮🇩";
  const isFemale = info.ownerGender === "female";
  card.innerHTML = `
    <div class="room-cover-v8" style="background-image:url('${info.photo || "assets/theme-default.jpg"}')">
      ${topLabel ? `<span class="room-top-badge-v8">${topLabel}</span>` : ""}
      <span class="room-count-badge-v8">ılı ${info.listenerCount || 0}</span>
      <div class="room-bottom-overlay-v8">
        <span>${flag}</span>
        <span>${info.title || "Room"}</span>
      </div>
    </div>
    <div class="room-host-row-v8">
      <span class="gender-dot-v8 ${isFemale ? "female" : "male"}">${isFemale ? "♀" : "♂"}</span>
      <span>${info.ownerName || "Host"}</span>
    </div>
  `;
  card.onclick = () => {
    window.saveRecentRoom(info);
    window.joinVoiceRoom(info.roomId, info.title, info.photo, info.ownerUid, info.ownerId);
  };
  return card;
}

function listenToLobbyRooms() {
  const grid = document.getElementById("room-list-grid");
  const extra = document.getElementById("room-list-grid-extra");
  if (!grid) return;

  if (currentLobbyCategory === "recent") {
    grid.innerHTML = "";
    const recent = getRecentRooms().filter(r => !lobbySearchQuery || (r.title || "").toLowerCase().includes(lobbySearchQuery));
    if (!recent.length) {
      grid.innerHTML = `<div style="grid-column:span 2;text-align:center;color:#94a3b8;padding:30px 10px;font-size:13px;">Belum ada riwayat ruangan yang dikunjungi.</div>`;
      return;
    }
    recent.forEach(r => grid.appendChild(buildRoomCardV8(r)));
    return;
  }

  if (currentLobbyCategory === "follow") {
    grid.innerHTML = "";
    const followed = getFollowedRooms().filter(r => !lobbySearchQuery || (r.title || "").toLowerCase().includes(lobbySearchQuery));
    if (!followed.length) {
      grid.innerHTML = `<div style="grid-column:span 2;text-align:center;color:#94a3b8;padding:30px 10px;font-size:13px;">Belum ada ruangan yang kamu ikuti. Tekan ikon 💗 di dalam room untuk mengikuti.</div>`;
      return;
    }
    followed.forEach(r => grid.appendChild(buildRoomCardV8(r)));
    return;
  }

  fbDb.ref("rooms").limitToLast(40).on("value", (snap) => {
    grid.innerHTML = "";
    if (extra) extra.innerHTML = "";

    const list = [
   { roomId: "official-party-01", title: "PanTalk Official Party", region: "ID", ownerName: "PanTalk System", ownerGender: "male", photo: "assets/theme-default.jpg", ownerUid: "system", ownerId: "100001", pushScore: 999999, listenerCount: 25 }
    ];
    snap.forEach((child) => {
      const info = (child.val() || {}).info;
      if (!info || info.roomId === "official-party-01") return;
      list.push({ ...info, pushScore: Number(info.pushScore || 0) });
    });

    const filtered = list
      .filter(r => !lobbySearchQuery || (r.title || "").toLowerCase().includes(lobbySearchQuery) || String(r.ownerId || "").includes(lobbySearchQuery))
      .sort((a, b) => b.pushScore - a.pushScore);

    filtered.forEach((info, idx) => {
      const badge = idx === 0 ? "Hari Top 1" : idx === 1 ? "Hari Top 2" : idx < 4 ? `Hari Top ${idx + 1}` : "";
      if (idx < 4 || !extra) grid.appendChild(buildRoomCardV8(info, badge));
      else extra.appendChild(buildRoomCardV8(info));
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
  const welcomeEl = document.getElementById("lobby-welcome-msg");
  if (welcomeEl) welcomeEl.textContent = t.welcome;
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

  const lobbyAvatar = document.getElementById("lobby-avatar");
  if (lobbyAvatar) lobbyAvatar.src = avatar;
  const lobbyName = document.getElementById("lobby-name");
  if (lobbyName) lobbyName.textContent = name;
  const lobbyMeta = document.getElementById("lobby-meta");
  if (lobbyMeta) lobbyMeta.textContent = `ID: ${p.pantalkId || "100001"} • 🪙 ${coins}`;

  const profileAvatar = document.getElementById("profile-page-avatar");
  if (profileAvatar) profileAvatar.src = avatar;
  const profileName = document.getElementById("profile-page-name");
  if (profileName) profileName.textContent = name;
  const profileId = document.getElementById("profile-page-id");
  if (profileId) profileId.textContent = `ID: ${p.pantalkId || "100001"}`;

  switchScreen("screen-main");
  renderCheckinGrid();
  const state = getCheckinState();
  if (state.lastDate !== getTodayKey()) {
    document.getElementById("checkin-modal")?.classList.remove("hidden");
  }
}

// ========================================================
// CHECK-IN HARIAN (Reset Jam 12:00 Malam, Berurutan 1-7)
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
  const currentDayIndex = alreadyClaimed ? state.streak - 1 : state.streak % 7;

  if (streakTxt) streakTxt.textContent = `Sudah check-in ${state.streak} hari`;
  grid.innerHTML = CHECKIN_REWARDS.map((amount, idx) => {
    const isClaimed = alreadyClaimed ? idx < state.streak : idx < (state.streak % 7);
    const isToday = !alreadyClaimed && idx === currentDayIndex;
    return `
      <div class="ci-v9-box ${idx === 6 ? "day-7" : ""} ${isClaimed ? "claimed" : ""} ${isToday ? "active-today" : ""}">
        <span class="ci-v9-day">${idx + 1}</span>
        <span class="ci-v9-coin">🪙</span>
        ${isClaimed ? `<span class="ci-v9-check">✓</span>` : `<span class="ci-v9-val">${amount.toLocaleString("id-ID")}</span>`}
      </div>
    `;
  }).join("");

  if (btn) {
    btn.disabled = alreadyClaimed;
    btn.textContent = alreadyClaimed ? "Sudah check-in" : `Klaim Hari ${currentDayIndex + 1}`;
    btn.onclick = async () => {
      if (alreadyClaimed || !activeUserProfile || !fbAuth.currentUser) return;
      const reward = CHECKIN_REWARDS[currentDayIndex];
      const newCoins = Number(activeUserProfile.coins || 0) + reward;
      activeUserProfile.coins = newCoins;
      await fbDb.ref("users/" + fbAuth.currentUser.uid + "/coins").set(newCoins);

      const newStreak = (state.streak % 7) + 1;
      localStorage.setItem("pantalk_checkin_state", JSON.stringify({ streak: newStreak, lastDate: today }));
      renderCheckinGrid();

      document.getElementById("checkin-popup-amount").textContent = reward.toLocaleString("id-ID");
      document.getElementById("checkin-success-popup").classList.remove("hidden");
    };
  }
}

// ========================================================
// DOMPET, DETAIL (PAYMENT / PENGELUARAN / PEMASUKAN) & EXCHANGE 45%
// ========================================================
function getWalletLogs(key) {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
}
window.addWalletExpense = function(label, amount) {
  const list = getWalletLogs("pantalk_wallet_expense");
  list.unshift({ label, amount, time: new Date().toLocaleString("id-ID") });
  localStorage.setItem("pantalk_wallet_expense", JSON.stringify(list.slice(0, 50)));
};
window.addWalletIncome = function(label, amount, giftType = "normal") {
  const diamondGain = giftType === "lucky" ? Math.floor(amount * 0.20) : amount;
  const list = getWalletLogs("pantalk_wallet_income");
  list.unshift({ label: `${label} (${giftType === "lucky" ? "Lucky 20%" : "100%"})`, amount: diamondGain, time: new Date().toLocaleString("id-ID") });
  localStorage.setItem("pantalk_wallet_income", JSON.stringify(list.slice(0, 50)));
  if (activeUserProfile && fbAuth.currentUser) {
    activeUserProfile.diamonds = Number(activeUserProfile.diamonds || 0) + diamondGain;
    fbDb.ref("users/" + fbAuth.currentUser.uid + "/diamonds").set(activeUserProfile.diamonds);
  }
};

window.openWalletModal = function(tab = "koin") {
  if (!activeUserProfile) return;
  document.getElementById("wallet-coin-balance").textContent = Number(activeUserProfile.coins || 0).toLocaleString("id-ID");
  document.getElementById("wallet-diamond-balance").textContent = Number(activeUserProfile.diamonds || 0).toLocaleString("id-ID");
  switchWalletTab(tab);
  document.getElementById("wallet-modal").classList.remove("hidden");
};
window.switchWalletTab = function(tab) {
  document.getElementById("wtab-koin").classList.toggle("active", tab === "koin");
  document.getElementById("wtab-diamond").classList.toggle("active", tab === "diamond");
  document.getElementById("wallet-pane-koin").classList.toggle("hidden", tab !== "koin");
  document.getElementById("wallet-pane-diamond").classList.toggle("hidden", tab !== "diamond");
};
document.getElementById("input-exchange-diamond")?.addEventListener("input", (e) => {
  const val = Math.max(0, Number(e.target.value || 0));
  const netCoins = Math.floor(val * 0.55);
  document.getElementById("exchange-preview").textContent = `Diterima: ${netCoins.toLocaleString("id-ID")} Koin (potongan 45%)`;
});
window.executeDiamondExchange = async function() {
  if (!activeUserProfile || !fbAuth.currentUser) return;
  const val = Math.floor(Number(document.getElementById("input-exchange-diamond").value || 0));
  const curDia = Number(activeUserProfile.diamonds || 0);
  if (val <= 0 || val > curDia) return alert("Jumlah Diamond tidak mencukupi.");
  const netCoins = Math.floor(val * 0.55);
  activeUserProfile.diamonds = curDia - val;
  activeUserProfile.coins = Number(activeUserProfile.coins || 0) + netCoins;
  await fbDb.ref("users/" + fbAuth.currentUser.uid).update({ diamonds: activeUserProfile.diamonds, coins: activeUserProfile.coins });
  document.getElementById("wallet-diamond-balance").textContent = activeUserProfile.diamonds.toLocaleString("id-ID");
  document.getElementById("wallet-coin-balance").textContent = activeUserProfile.coins.toLocaleString("id-ID");
  document.getElementById("input-exchange-diamond").value = "";
  document.getElementById("exchange-preview").textContent = "Diterima: 0 Koin";
  alert(`Exchange berhasil! +${netCoins.toLocaleString("id-ID")} Koin.`);
};

window.openWalletDetailModal = function(tab = "payment") {
  switchDetailTab(tab);
  document.getElementById("wallet-detail-modal").classList.remove("hidden");
};
window.switchDetailTab = function(tab) {
  ["payment","expense","income"].forEach(t => document.getElementById("dtab-" + t)?.classList.toggle("active", t === tab));
  const box = document.getElementById("wallet-detail-content");
  if (tab === "payment") {
    box.innerHTML = [
      { p: "50.000 Koin", h: "Rp 10.000" },
      { p: "250.000 Koin", h: "Rp 45.000" },
      { p: "1.000.000 Koin", h: "Rp 160.000" }
    ].map(x => `<div class="detail-row-item"><span>🪙 ${x.p}</span><strong>${x.h}</strong></div>`).join("");
    return;
  }
  const logs = getWalletLogs(tab === "expense" ? "pantalk_wallet_expense" : "pantalk_wallet_income");
  box.innerHTML = logs.length
    ? logs.map(l => `<div class="detail-row-item"><span>${l.label}<br><small style="color:#94a3b8">${l.time}</small></span><strong>${tab === "expense" ? "🪙 -" : "💎 +"}${Number(l.amount).toLocaleString("id-ID")}</strong></div>`).join("")
    : `<div style="text-align:center;color:#94a3b8;padding:20px;font-size:12px;">Belum ada riwayat.</div>`;
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPanTalkApp);
else initPanTalkApp();

/* =========================================
   HANDLER v11: HEADER DINAMIS, MOMENT, MESSAGE, PROFIL, TOKO & CHECK-IN FAB
   ========================================= */
const _origSwitchLobbyTab = window.switchLobbyTab;
window.switchLobbyTab = function(tabName) {
  if (typeof _origSwitchLobbyTab === 'function') _origSwitchLobbyTab(tabName);

  const gHome = document.getElementById('header-home-group');
  const gMoment = document.getElementById('header-moment-group');
  const gMsg = document.getElementById('header-message-group');
  const topHeader = document.getElementById('lobby-top-header');
  const fabCheckin = document.getElementById('btn-open-checkin');
  const fabMoment = document.getElementById('btn-open-create-moment');

  if (gHome) gHome.classList.toggle('hidden', tabName !== 'rooms');
  if (gMoment) gMoment.classList.toggle('hidden', tabName !== 'moment');
  if (gMsg) gMsg.classList.toggle('hidden', tabName !== 'message');
  if (topHeader) topHeader.classList.toggle('hidden', tabName === 'profile');

  if (fabCheckin) fabCheckin.classList.toggle('hidden', tabName !== 'rooms');
  if (fabMoment) fabMoment.classList.toggle('hidden', tabName !== 'moment');
};

window.switchMomentTab = function(cat, btn) {
  btn.parentElement.querySelectorAll('.top-tab-item').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
};

window.switchMessageTab = function(tab, btn) {
  btn.parentElement.querySelectorAll('.top-tab-item').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('msg-pane-message')?.classList.toggle('hidden', tab !== 'message');
  document.getElementById('msg-pane-friends')?.classList.toggle('hidden', tab !== 'friends');
};

window.openSimplePageModal = function(title, body) {
  const t = document.getElementById('simple-page-title');
  const b = document.getElementById('simple-page-body');
  if (t) t.textContent = title;
  if (b) b.textContent = body;
  document.getElementById('simple-page-modal')?.classList.remove('hidden');
};

window.openOfficialMessageView = function() {
  window.openSimplePageModal('Pesan Official PanTalk', 'Selamat datang di PanTalk! Informasi resmi dan pembaruan penting akan ditampilkan di sini.');
};

window.openLevelModal = function() {
  document.getElementById('level-modal')?.classList.remove('hidden');
};

window.openShopModal = function() {
  document.getElementById('shop-modal')?.classList.remove('hidden');
};

window.submitNewMoment = function() {
  const txtEl = document.getElementById('input-moment-text');
  const text = (txtEl?.value || '').trim();
  if (!text) return alert('Tulis teks terlebih dahulu.');
  const feed = document.getElementById('moment-feed-list');
  if (feed) {
    const card = document.createElement('div');
    card.className = 'glass-card-3d';
    card.style.marginBottom = '10px';
    card.style.padding = '14px';
    card.innerHTML = `<strong style="color:#38bdf8;">Moment Saya</strong><p style="margin-top:6px;font-size:14px;">${text.replace(/</g,'&lt;')}</p>`;
    feed.prepend(card);
  }
  if (txtEl) txtEl.value = '';
  document.getElementById('create-moment-modal')?.classList.add('hidden');
};

// Sinkronisasi tanda centang hijau pada tombol Check-In melayang di Home
setInterval(() => {
  const btn = document.getElementById('btn-claim-checkin');
  const badge = document.getElementById('fab-checkin-badge');
  if (btn && badge) {
    const claimed = /sudah/i.test(btn.textContent || '');
    badge.classList.toggle('hidden', !claimed);
  }
}, 1000);
