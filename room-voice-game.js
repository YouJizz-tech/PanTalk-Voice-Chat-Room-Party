const AGORA_APP_ID = "71ee24be956841b0a86769748c771051";
const AGORA_TOKEN = null;

let rtcClient = null;
let localAudioTrack = null;
let isAgoraJoined = false;
let currentRoomId = null;
let currentRoomOwnerUid = null;
let currentSeatCount = 8;
let currentSeatIndex = -1;
let selectedSeatIndex = -1;
let selectedTargetUser = null;
let isMicMuted = false;
let isSpeakerMuted = false;
let roomSeatsListener = null;
let roomChatListener = null;

// GIFT & COMBO CONFIG
const COMBO_NORMAL = [1, 5, 10, 15, 20];
const COMBO_LUCKY = [1, 7, 17, 66, 77, 599, 777, 1250, 2000];
let currentGiftCategory = "gift";
let currentComboVal = 1;

// AMPAO CONFIG
let currentAmpaoType = "normal";
let selectedAmpaoAmount = 50000;
let selectedAmpaoSplit = 5;
let selectedAmpaoTimer = "Langsung";

function initAgoraClient() {
  if (!rtcClient && window.AgoraRTC) {
    rtcClient = AgoraRTC.createClient({ mode: "live", codec: "vp8" });
    rtcClient.setClientRole("audience");
    rtcClient.on("user-published", async (user, mediaType) => {
      await rtcClient.subscribe(user, mediaType);
      if (mediaType === "audio" && !isSpeakerMuted) user.audioTrack.play();
    });
  }
}

window.joinVoiceRoom = async function(roomId, roomTitle, roomPhoto, ownerUid, ownerId) {
  const user = firebase.auth().currentUser;
  if (!user) return alert("Silakan login terlebih dahulu!");

  currentRoomId = roomId;
  currentRoomOwnerUid = ownerUid || user.uid;
  currentSeatIndex = -1;
  isMicMuted = false;
  isAgoraJoined = false;

  document.getElementById("active-room-title").innerText = roomTitle || "PanTalk Party Room";
  document.getElementById("active-room-id").innerText = "ID: " + (ownerId || roomId);
  if (roomPhoto) document.getElementById("active-room-photo").src = roomPhoto;
  document.getElementById("btn-follow-room")?.classList.remove("hidden");

  document.getElementById("screen-main")?.classList.add("hidden");
  document.getElementById("screen-room")?.classList.remove("hidden");
  document.getElementById("btn-room-mic")?.classList.add("hidden");

  initAgoraClient();
  try {
    if (rtcClient) {
      await rtcClient.setClientRole("audience");
      await rtcClient.join(AGORA_APP_ID, roomId, AGORA_TOKEN, user.uid);
      isAgoraJoined = true;
    }
  } catch (err) {
    console.warn("Agora join info:", err.message);
  }

  listenToRoomSeats(roomId);
  listenToRoomChat(roomId);
  sendSystemRoomChat(roomId, "bergabung ke dalam ruang suara.");
};

window.keepRoomBackground = function() {
  document.getElementById("room-exit-modal")?.classList.add("hidden");
  document.getElementById("screen-room")?.classList.add("hidden");
  document.getElementById("screen-main")?.classList.remove("hidden");
};

window.leaveVoiceRoom = async function() {
  document.getElementById("room-exit-modal")?.classList.add("hidden");
  if (currentRoomId && currentSeatIndex !== -1) await leaveMicSeat();
  if (rtcClient && isAgoraJoined) { try { await rtcClient.leave(); } catch (e) {} }
  isAgoraJoined = false;
  if (roomSeatsListener && currentRoomId) firebase.database().ref(`rooms/${currentRoomId}/seats`).off("value", roomSeatsListener);
  if (roomChatListener && currentRoomId) firebase.database().ref(`rooms/${currentRoomId}/messages`).off("value", roomChatListener);
  currentRoomId = null;
  document.getElementById("screen-room")?.classList.add("hidden");
  document.getElementById("screen-main")?.classList.remove("hidden");
};

window.followCurrentRoom = function() {
  document.getElementById("btn-follow-room")?.classList.add("hidden");
  if (typeof window.saveFollowedRoom === "function" && currentRoomId) {
    window.saveFollowedRoom({
      roomId: currentRoomId,
      title: document.getElementById("active-room-title")?.innerText || "Room",
      photo: document.getElementById("active-room-photo")?.src || "assets/theme-default.jpg",
      ownerUid: currentRoomOwnerUid,
      ownerId: document.getElementById("active-room-id")?.innerText.replace("ID: ", "") || "",
      region: "ID"
    });
  }
};

function listenToRoomSeats(roomId) {
  const ref = firebase.database().ref(`rooms/${roomId}/seats`);
  roomSeatsListener = ref.on("value", (snap) => renderMicSeats(snap.val() || {}));
}

function renderMicSeats(seatsData) {
  const grid = document.getElementById("seat-grid");
  if (!grid) return;
  grid.className = "seat-grid-container seats-" + currentSeatCount;
  grid.innerHTML = "";
  const user = firebase.auth().currentUser;
  const isOwner = user && user.uid === currentRoomOwnerUid;

  for (let i = 0; i < currentSeatCount; i++) {
    const occ = seatsData[i];
    const seatEl = document.createElement("div");
    seatEl.className = "mic-seat" + (occ ? " occupied" : "");

    if (occ) {
      const houseTag = occ.uid === currentRoomOwnerUid ? "🏠 " : "";
      seatEl.innerHTML = `<div class="seat-avatar"><span>${(occ.name || "U")[0].toUpperCase()}</span></div><div class="seat-name">${houseTag}${occ.name || "User"}</div>`;
      seatEl.onclick = () => {
        if (isOwner && occ.uid !== user.uid) {
          selectedSeatIndex = i;
          selectedTargetUser = occ;
          openSeatActionModal(i, true);
        } else {
          openUserProfilePopup(occ);
        }
      };
    } else {
      seatEl.innerHTML = `<div class="seat-avatar"><span>+</span></div><div class="seat-name">No. ${i + 1}</div>`;
      seatEl.onclick = () => {
        if (isOwner) {
          selectedSeatIndex = i;
          openSeatActionModal(i, false);
        } else {
          takeMicSeat(i);
        }
      };
    }
    grid.appendChild(seatEl);
  }
}

function openSeatActionModal(idx, occupied) {
  document.getElementById("seat-action-title").textContent = "Kursi No. " + (idx + 1);
  document.getElementById("btn-seat-kick-mic").classList.toggle("hidden", !occupied);
  document.getElementById("seat-action-modal").classList.remove("hidden");
}

window.ownerSeatAction = async function(act) {
  document.getElementById("seat-action-modal")?.classList.add("hidden");
  if (act === "sit") return takeMicSeat(selectedSeatIndex);
  if (act === "kick") {
    await firebase.database().ref(`rooms/${currentRoomId}/seats/${selectedSeatIndex}`).remove();
    return;
  }
  alert("Aksi kursi: " + act.toUpperCase());
};

async function takeMicSeat(seatIndex) {
  const user = firebase.auth().currentUser;
  if (!user || !currentRoomId) return;
  if (!isAgoraJoined) return alert("Sedang menyambungkan suara ke ruangan, coba 2 detik lagi...");

  if (currentSeatIndex !== -1) await leaveMicSeat();
  try {
    await rtcClient.setClientRole("host");
    localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack({ encoderConfig: "speech_low_latency" });
    await rtcClient.publish([localAudioTrack]);
    const p = (await firebase.database().ref(`users/${user.uid}`).once("value")).val() || {};
    const name = p.nickname || p.username || (user.email ? user.email.split("@")[0] : "User");
    await firebase.database().ref(`rooms/${currentRoomId}/seats/${seatIndex}`).set({ uid: user.uid, name, muted: false, joinedAt: Date.now() });
    currentSeatIndex = seatIndex;
    isMicMuted = false;
    const micBtn = document.getElementById("btn-room-mic");
    micBtn.classList.remove("hidden");
    micBtn.innerText = "🎙️";
  } catch (err) {
    alert("Gagal mengaktifkan mikrofon: " + err.message);
  }
}

async function leaveMicSeat() {
  if (localAudioTrack) { localAudioTrack.stop(); localAudioTrack.close(); localAudioTrack = null; }
  if (rtcClient && isAgoraJoined) { try { await rtcClient.unpublish(); await rtcClient.setClientRole("audience"); } catch (e) {} }
  if (currentRoomId && currentSeatIndex !== -1) await firebase.database().ref(`rooms/${currentRoomId}/seats/${currentSeatIndex}`).remove();
  currentSeatIndex = -1;
  document.getElementById("btn-room-mic")?.classList.add("hidden");
}

window.toggleRoomMic = async function() {
  if (!localAudioTrack || currentSeatIndex === -1) return;
  isMicMuted = !isMicMuted;
  await localAudioTrack.setEnabled(!isMicMuted);
  document.getElementById("btn-room-mic").innerText = isMicMuted ? "🔇" : "🎙️";
};

window.toggleRoomSpeaker = function() {
  isSpeakerMuted = !isSpeakerMuted;
  document.getElementById("btn-room-speaker").innerText = isSpeakerMuted ? "🔇" : "🔊";
};

// POPUP PROFIL USER LAIN
window.openUserProfilePopup = function(u) {
  selectedTargetUser = u;
  document.getElementById("uc-name").textContent = u.name || "User";
  document.getElementById("uc-id").textContent = "ID: " + (u.pantalkId || "100001");
  document.getElementById("uc-warn-menu").classList.add("hidden");
  document.getElementById("uc-more-menu").classList.add("hidden");
  document.getElementById("user-profile-popup").classList.remove("hidden");
};
window.tagUserInChat = function() {
  const input = document.getElementById("room-chat-input");
  if (input && selectedTargetUser) input.value = `@${selectedTargetUser.name} ` + input.value;
  document.getElementById("user-profile-popup").classList.add("hidden");
};
window.toggleWarnMenu = () => document.getElementById("uc-warn-menu").classList.toggle("hidden");
window.toggleMoreMenu = () => document.getElementById("uc-more-menu").classList.toggle("hidden");
window.moderateRoomUser = (act) => { alert(act === "ban" ? "User di-banned dari room ini." : "User di-kick."); document.getElementById("user-profile-popup").classList.add("hidden"); };
window.moreUserAction = (act) => { alert("Berhasil: " + act); document.getElementById("user-profile-popup").classList.add("hidden"); };

// HEADER MODALS
window.openRoomExitModal = () => document.getElementById("room-exit-modal").classList.remove("hidden");
window.openRoomShareModal = () => document.getElementById("room-share-modal").classList.remove("hidden");
window.openRoomSettingsModal = () => document.getElementById("room-settings-modal").classList.remove("hidden");
window.shareRoomLink = (t) => {
  const url = window.location.href;
  if (t === "copy") navigator.clipboard?.writeText(url);
  alert("Tautan ruangan disiapkan untuk: " + t.toUpperCase());
  document.getElementById("room-share-modal").classList.add("hidden");
};
window.setRoomSeatCount = (n) => { currentSeatCount = n; renderMicSeats({}); };
window.setRoomMicMode = (m) => alert("Mode Mic diubah ke: " + m.toUpperCase());
window.addRoomAdminById = () => alert("Admin ditambahkan untuk ID: " + document.getElementById("setting-admin-id").value);
window.saveRoomSettings = () => {
  const newName = document.getElementById("setting-room-name").value.trim();
  if (newName) document.getElementById("active-room-title").innerText = newName;
  document.getElementById("room-settings-modal").classList.add("hidden");
};

// CHAT ROOM
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("room-chat-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("room-chat-input");
    const user = firebase.auth().currentUser;
    if (!input.value.trim() || !user || !currentRoomId) return;
    const text = input.value.trim(); input.value = "";
    const p = (await firebase.database().ref(`users/${user.uid}`).once("value")).val() || {};
    await firebase.database().ref(`rooms/${currentRoomId}/messages`).push({ sender: p.nickname || "User", text, timestamp: Date.now() });
  });
});
function listenToRoomChat(roomId) {
  const box = document.getElementById("room-chat-box");
  roomChatListener = firebase.database().ref(`rooms/${roomId}/messages`).limitToLast(40).on("value", (snap) => {
    if (!box) return; box.innerHTML = "";
    snap.forEach(c => {
      const m = c.val();
      const div = document.createElement("div");
      div.style.cssText = m.isGift ? "background:rgba(245,158,11,0.18);border:1px solid #f59e0b;padding:5px 9px;border-radius:8px;margin-bottom:5px;color:#fde68a;font-size:12px;" : "margin-bottom:5px;font-size:12.5px;";
      div.innerHTML = `<b>${m.sender}:</b> ${m.text}`;
      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  });
}
async function sendSystemRoomChat(roomId, text) {
  const user = firebase.auth().currentUser;
  if (!user) return;
  await firebase.database().ref(`rooms/${roomId}/messages`).push({ sender: "Sistem", text: `${user.displayName || "User"} ${text}`, timestamp: Date.now() });
}

// GIFT 6x2 & COMBO DINAMIS
window.openGiftDrawer = function() {
  if (typeof closeAllSheets === "function") closeAllSheets();
  renderGiftGrid6x2();
  renderComboDropdown();
  document.getElementById("gift-drawer")?.classList.remove("hidden");
};
window.switchGiftCategory = function(cat, btn) {
  currentGiftCategory = cat;
  currentComboVal = 1;
  document.getElementById("btn-combo-select").textContent = "x1 ▾";
  document.querySelectorAll(".gift-cat-tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderGiftGrid6x2();
  renderComboDropdown();
};
function renderGiftGrid6x2() {
  const grid = document.getElementById("gift-grid-6x2");
  if (!grid) return;
  const emojis = ["🌹","💖","💎","👑","🏎️","🐉","🎀","🦋","🔥","🚀","🎂","🏆"];
  const prices = [100,200,500,1000,2500,5000,10000,15000,20000,50000,75000,100000];
  grid.innerHTML = emojis.map((em, i) => `<button type="button" class="gift-cell" onclick="sendComboGift('${em}', ${prices[i]})"><span class="ge">${em}</span><span class="gp">${prices[i]}</span></button>`).join("");
}
function renderComboDropdown() {
  const list = currentGiftCategory === "lucky" ? COMBO_LUCKY : COMBO_NORMAL;
  const dd = document.getElementById("combo-dropdown");
  dd.innerHTML = list.map(v => `<button type="button" onclick="selectCombo(${v})">x${v}</button>`).join("");
}
window.toggleComboMenu = () => document.getElementById("combo-dropdown").classList.toggle("hidden");
window.selectCombo = (v) => { currentComboVal = v; document.getElementById("btn-combo-select").textContent = `x${v} ▾`; document.getElementById("combo-dropdown").classList.add("hidden"); };
window.sendComboGift = async function(emoji, unitPrice) {
  const total = unitPrice * currentComboVal;
  if (!currentRoomId) return;
  await firebase.database().ref(`rooms/${currentRoomId}/messages`).push({ sender: "Gift", text: `mengirim ${emoji} x${currentComboVal} (🪙 ${total.toLocaleString("id-ID")})`, isGift: true, timestamp: Date.now() });
  closeAllSheets();
};

// EXTRA BOX, AMPAO & GAME
window.openRoomExtraBox = () => { closeAllSheets(); document.getElementById("extra-box-drawer").classList.remove("hidden"); };
window.openRoomInboxNotice = () => alert("Pesan & Notifikasi DM dibuka.");
window.openAmpaoModal = () => { closeAllSheets(); switchAmpaoType("normal"); document.getElementById("ampao-modal").classList.remove("hidden"); };
window.switchAmpaoType = function(type) {
  currentAmpaoType = type;
  document.getElementById("ampao-tab-normal").classList.toggle("active", type === "normal");
  document.getElementById("ampao-tab-global").classList.toggle("active", type === "global");
  const amounts = type === "global" ? [5000000,10000000,20000000,50000000,70000000,100000000] : [50000,100000,500000,1000000,2000000];
  document.getElementById("ampao-amount-grid").innerHTML = amounts.map((a,i)=>`<button type="button" class="chip-btn ${i===0?'active':''}" onclick="selectedAmpaoAmount=${a}">${(a/1000).toLocaleString("id-ID")}K</button>`).join("");
  const splitGrp = document.getElementById("ampao-split-group");
  splitGrp.classList.toggle("hidden", type === "global");
  if (type === "normal") {
    document.getElementById("ampao-split-grid").innerHTML = [5,10,20,30,40,50,60].map((s,i)=>`<button type="button" class="chip-btn ${i===0?'active':''}" onclick="selectedAmpaoSplit=${s}">${s}</button>`).join("");
  } else {
    selectedAmpaoSplit = 60;
  }
};
window.selectAmpaoTimer = (t, btn) => { selectedAmpaoTimer = t; btn.parentElement.querySelectorAll(".seg-btn").forEach(b=>b.classList.remove("active")); btn.classList.add("active"); };
window.sendAmpaoNow = async () => {
  await firebase.database().ref(`rooms/${currentRoomId}/messages`).push({ sender: "Ampao", text: `🧧 Ampao ${currentAmpaoType.toUpperCase()} 🪙 ${selectedAmpaoAmount.toLocaleString("id-ID")} dibagi ${selectedAmpaoSplit} (${selectedAmpaoTimer})!`, isGift: true, timestamp: Date.now() });
  document.getElementById("ampao-modal").classList.add("hidden");
};

window.openGameDrawer = () => { closeAllSheets(); document.getElementById("game-drawer").classList.remove("hidden"); };
window.launchMiniGame = (t, u) => { closeAllSheets(); document.getElementById("iframe-game-title").innerText = t; document.getElementById("mini-game-frame").src = u; document.getElementById("game-iframe-box").classList.remove("hidden"); };
window.closeMiniGame = () => { document.getElementById("game-iframe-box").classList.add("hidden"); document.getElementById("mini-game-frame").src = "about:blank"; };
