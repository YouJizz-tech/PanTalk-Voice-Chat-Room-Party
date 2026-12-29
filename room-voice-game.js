// =========================================================
// KONFIGURASI VOICE ROOM & AGORA
// =========================================================
const AGORA_APP_ID = "71ee24be956841b0a86769748c771051";
const AGORA_TOKEN = null;            // Isi token manual jika uji coba
const AGORA_TOKEN_SERVER_URL = "";   // Isi URL Token Server (Option B) jika sudah siap
const DEFAULT_SEAT_COUNT = 8;
const DEFAULT_AVATAR = "assets/logo-pantalk.jpg";
const DEFAULT_ROOM_PHOTO = "assets/theme-default.jpg";
const JOIN_LOG_COOLDOWN_MS = 2 * 60 * 1000; // Cooldown 2 menit anti-spam log bergabung

// GIFT & COMBO CONFIG (Dikosongkan sementara)
const COMBO_NORMAL = [];
const COMBO_LUCKY = [];
// =========================================================

let rtcClient = null;
let localAudioTrack = null;
let isAgoraJoined = false;
let currentRoomId = null;
let currentRoomOwnerUid = null;
let currentRoomOwnerId = "";
let currentSeatCount = DEFAULT_SEAT_COUNT;
let currentMicMode = "free";
let currentSeatIndex = -1;
let selectedSeatIndex = -1;
let selectedTargetUser = null;
let isMicMuted = false;
let isSpeakerMuted = false;
let cachedUserProfile = null;
let latestSeatsData = {};
let latestSeatStates = {};
let currentGiftCategory = "gift";
let currentComboVal = 1;
let currentAmpaoType = "normal";
let selectedAmpaoTimer = "Langsung";

// Penjaga state agar tidak race condition / duplikasi
let isRoomBackgrounded = false;
let isJoiningRoom = false;
let isTakingSeat = false;
let isLeavingSeat = false;
let activeSeatRef = null;

// Referensi listener Firebase agar tidak duplikat dan bersih saat keluar room
let roomSeatsRef = null;
let roomSeatsHandler = null;
let roomSeatStatesRef = null;
let roomSeatStatesHandler = null;
let roomChatRef = null;
let roomChatHandler = null;
let roomInfoRef = null;
let roomInfoHandler = null;

function getRoomDb() {
  return typeof db !== "undefined" ? db : firebase.database();
}

function getRoomAuth() {
  return typeof auth !== "undefined" ? auth : firebase.auth();
}

function hideRoomEl(id) {
  document.getElementById(id)?.classList.add("hidden");
}

function showRoomEl(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function safeCloseSheets() {
  if (typeof window.closeAllSheets === "function") {
    window.closeAllSheets();
    return;
  }
  ["gift-drawer", "game-drawer", "extra-box-drawer", "room-settings-modal", "room-share-modal", "seat-action-modal"].forEach(hideRoomEl);
}

function updateMicButtonUI() {
  const micBtn = document.getElementById("btn-room-mic");
  if (!micBtn) return;
  if (currentSeatIndex === -1) {
    micBtn.classList.add("hidden");
  } else {
    micBtn.classList.remove("hidden");
    micBtn.innerText = isMicMuted ? "🔇" : "🎙️";
  }
}

function bindSeatOnDisconnect(roomId, seatIndex) {
  if (activeSeatRef) {
    activeSeatRef.onDisconnect().cancel().catch(() => {});
  }
  activeSeatRef = getRoomDb().ref(`rooms/${roomId}/seats/${seatIndex}`);
  activeSeatRef.onDisconnect().remove().catch(() => {});
}

function clearSeatOnDisconnect() {
  if (activeSeatRef) {
    activeSeatRef.onDisconnect().cancel().catch(() => {});
    activeSeatRef = null;
  }
}

// Pastikan 1 UID hanya tampil di 1 kursi (ambil entri joinedAt terbaru)
function buildUniqueSeatsMap(seatsData) {
  const bestByUid = new Map();
  Object.entries(seatsData || {}).forEach(([key, occ]) => {
    if (!occ || !occ.uid) return;
    const prev = bestByUid.get(occ.uid);
    const ts = Number(occ.joinedAt || 0);
    if (!prev || ts > prev.ts || (ts === prev.ts && Number(key) < Number(prev.key))) {
      bestByUid.set(occ.uid, { key: String(key), occ, ts });
    }
  });
  const result = {};
  bestByUid.forEach(({ key, occ }) => {
    result[key] = occ;
  });
  return result;
}

async function getCurrentRoomUserProfile(uid) {
  if (cachedUserProfile && cachedUserProfile.uid === uid) return cachedUserProfile;
  try {
    const snap = await getRoomDb().ref(`users/${uid}`).once("value");
    const p = snap.val() || {};
    cachedUserProfile = {
      uid,
      pantalkId: p.pantalkId || "100001",
      name: p.nickname || p.username || "User",
      avatar: p.avatar || DEFAULT_AVATAR
    };
  } catch (err) {
    console.warn("Gagal membaca profil room:", err.message);
    const u = getRoomAuth().currentUser;
    cachedUserProfile = {
      uid,
      pantalkId: "100001",
      name: u?.displayName || "User",
      avatar: u?.photoURL || DEFAULT_AVATAR
    };
  }
  return cachedUserProfile;
}

function detachRoomListeners() {
  if (roomSeatsRef && roomSeatsHandler) roomSeatsRef.off("value", roomSeatsHandler);
  if (roomSeatStatesRef && roomSeatStatesHandler) roomSeatStatesRef.off("value", roomSeatStatesHandler);
  if (roomChatRef && roomChatHandler) roomChatRef.off("value", roomChatHandler);
  if (roomInfoRef && roomInfoHandler) roomInfoRef.off("value", roomInfoHandler);
  roomSeatsRef = roomSeatsHandler = null;
  roomSeatStatesRef = roomSeatStatesHandler = null;
  roomChatRef = roomChatHandler = null;
  roomInfoRef = roomInfoHandler = null;
}

async function fetchAgoraToken(channelName, uid) {
  if (!AGORA_TOKEN_SERVER_URL) return AGORA_TOKEN;
  try {
    const sep = AGORA_TOKEN_SERVER_URL.includes("?") ? "&" : "?";
    const url = `${AGORA_TOKEN_SERVER_URL}${sep}channel=${encodeURIComponent(channelName)}&uid=${encodeURIComponent(uid)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    return data.token || null;
  } catch (err) {
    console.warn("Token Server Agora gagal:", err.message);
    return AGORA_TOKEN;
  }
}

function initAgoraClient() {
  if (!rtcClient && window.AgoraRTC) {
    rtcClient = AgoraRTC.createClient({ mode: "live", codec: "vp8" });
    rtcClient.setClientRole("audience");
    rtcClient.on("user-published", async (user, mediaType) => {
      try {
        await rtcClient.subscribe(user, mediaType);
        if (mediaType === "audio" && user.audioTrack && !isSpeakerMuted) {
          user.audioTrack.play();
        }
      } catch (err) {
        console.warn("Agora subscribe error:", err.message);
      }
    });
    rtcClient.on("user-unpublished", (user, mediaType) => {
      if (mediaType === "audio" && user.audioTrack) {
        try { user.audioTrack.stop(); } catch (e) {}
      }
    });
  }
}

window.joinVoiceRoom = async function(roomId, roomTitle, roomPhoto, ownerUid, ownerId) {
  const user = getRoomAuth().currentUser;
  if (!user) return alert("Silakan login terlebih dahulu!");

  // Jika user kembali ke room yang masih disimpan di background, tampilkan ulang tanpa rejoin/spam chat
  if (currentRoomId === roomId) {
    isRoomBackgrounded = false;
    hideRoomEl("screen-main");
    showRoomEl("screen-room");
    updateMicButtonUI();
    renderMicSeats(latestSeatsData);
    return;
  }

  if (isJoiningRoom) return;
  isJoiningRoom = true;

  try {
    if (currentRoomId && currentRoomId !== roomId) {
      await window.leaveVoiceRoom();
    }
    detachRoomListeners();

    currentRoomId = roomId;
    currentRoomOwnerUid = ownerUid || user.uid;
    currentRoomOwnerId = ownerId || roomId;
    currentSeatCount = DEFAULT_SEAT_COUNT;
    currentMicMode = "free";
    currentSeatIndex = -1;
    isMicMuted = false;
    isAgoraJoined = false;
    isRoomBackgrounded = false;
    latestSeatsData = {};
    latestSeatStates = {};
    cachedUserProfile = null;

    const titleEl = document.getElementById("active-room-title");
    if (titleEl) titleEl.innerText = roomTitle || "PanTalk Party Room";
    const idEl = document.getElementById("active-room-id");
    if (idEl) idEl.innerText = "ID: " + currentRoomOwnerId;
    const photoEl = document.getElementById("active-room-photo");
    if (photoEl) photoEl.src = roomPhoto || DEFAULT_ROOM_PHOTO;
    showRoomEl("btn-follow-room");

    hideRoomEl("screen-main");
    showRoomEl("screen-room");
    updateMicButtonUI();
    renderMicSeats({});

    await getCurrentRoomUserProfile(user.uid);
    if (currentRoomId !== roomId) return;

    listenToRoomInfo(roomId);
    listenToRoomSeats(roomId);
    listenToRoomSeatStates(roomId);
    listenToRoomChat(roomId);
    await sendSystemRoomChat(roomId, "bergabung ke dalam ruang suara.", true);

    initAgoraClient();
    if (rtcClient && currentRoomId === roomId) {
      try {
        const token = await fetchAgoraToken(roomId, user.uid);
        if (currentRoomId !== roomId) return;
        await rtcClient.setClientRole("audience");
        await rtcClient.join(AGORA_APP_ID, roomId, token, user.uid);
        isAgoraJoined = true;
      } catch (err) {
        console.warn("Agora join info:", err.message);
      }
    }
  } finally {
    isJoiningRoom = false;
  }
};

window.keepRoomBackground = function() {
  isRoomBackgrounded = true;
  hideRoomEl("room-exit-modal");
  hideRoomEl("screen-room");
  showRoomEl("screen-main");
};

window.leaveVoiceRoom = async function() {
  hideRoomEl("room-exit-modal");
  safeCloseSheets();
  if (currentRoomId && currentSeatIndex !== -1) {
    await leaveMicSeat();
  }
  clearSeatOnDisconnect();
  if (rtcClient && isAgoraJoined) {
    try { await rtcClient.leave(); } catch (e) {}
  }
  isAgoraJoined = false;
  isRoomBackgrounded = false;
  isTakingSeat = false;
  isLeavingSeat = false;
  detachRoomListeners();
  currentRoomId = null;
  currentRoomOwnerUid = null;
  currentSeatIndex = -1;
  latestSeatsData = {};
  latestSeatStates = {};
  cachedUserProfile = null;
  updateMicButtonUI();
  hideRoomEl("screen-room");
  showRoomEl("screen-main");
};

window.followCurrentRoom = function() {
  hideRoomEl("btn-follow-room");
  if (typeof window.saveFollowedRoom === "function" && currentRoomId) {
    window.saveFollowedRoom({
      roomId: currentRoomId,
      title: document.getElementById("active-room-title")?.innerText || "Room",
      photo: document.getElementById("active-room-photo")?.src || DEFAULT_ROOM_PHOTO,
      ownerUid: currentRoomOwnerUid,
      ownerId: currentRoomOwnerId,
      region: "ID"
    });
  }
};

function listenToRoomInfo(roomId) {
  roomInfoRef = getRoomDb().ref(`rooms/${roomId}/info`);
  roomInfoHandler = (snap) => {
    const info = snap.val();
    if (!info) return;
    if (info.title) {
      const titleEl = document.getElementById("active-room-title");
      if (titleEl) titleEl.innerText = info.title;
    }
    if (info.photo) {
      const photoEl = document.getElementById("active-room-photo");
      if (photoEl) photoEl.src = info.photo;
    }
    if (info.ownerUid && info.ownerUid !== currentRoomOwnerUid) {
      currentRoomOwnerUid = info.ownerUid;
      renderMicSeats(latestSeatsData);
    }
    const nextCount = Number(info.seatCount);
    if ([8, 12, 20].includes(nextCount) && nextCount !== currentSeatCount) {
      currentSeatCount = nextCount;
      renderMicSeats(latestSeatsData);
    }
    if (info.micMode) {
      currentMicMode = info.micMode;
    }
  };
  roomInfoRef.on("value", roomInfoHandler, (err) => console.warn("Room info error:", err.message));
}

function listenToRoomSeats(roomId) {
  roomSeatsRef = getRoomDb().ref(`rooms/${roomId}/seats`);
  roomSeatsHandler = (snap) => {
    const rawSeats = snap.val() || {};
    latestSeatsData = rawSeats;
    const user = getRoomAuth().currentUser;

    if (user && !isTakingSeat && !isLeavingSeat) {
      const mySeatKeys = Object.entries(rawSeats)
        .filter(([, occ]) => occ && occ.uid === user.uid)
        .map(([key]) => String(key))
        .sort((a, b) => {
          const diff = Number(rawSeats[b]?.joinedAt || 0) - Number(rawSeats[a]?.joinedAt || 0);
          return diff !== 0 ? diff : Number(a) - Number(b);
        });

      if (mySeatKeys.length > 0) {
        const keepKey = (currentSeatIndex !== -1 && mySeatKeys.includes(String(currentSeatIndex)))
          ? String(currentSeatIndex)
          : mySeatKeys[0];

        // Bersihkan kursi duplikat milik user sendiri di Firebase (mis. sisa bug lama / reload)
        if (mySeatKeys.length > 1) {
          const cleanupUpdates = {};
          mySeatKeys.forEach((k) => {
            if (k !== keepKey) cleanupUpdates[k] = null;
          });
          getRoomDb().ref(`rooms/${roomId}/seats`).update(cleanupUpdates).catch(() => {});
        }

        const keepIdx = Number(keepKey);
        if (currentSeatIndex !== keepIdx) {
          currentSeatIndex = keepIdx;
          bindSeatOnDisconnect(roomId, keepIdx);

          // Jika kursi dipulihkan setelah reload dan mic lokal belum aktif, set ke mute agar aman
          if (!localAudioTrack) {
            isMicMuted = true;
            if (!rawSeats[keepKey]?.muted) {
              getRoomDb().ref(`rooms/${roomId}/seats/${keepKey}/muted`).set(true).catch(() => {});
            }
          } else {
            isMicMuted = Boolean(rawSeats[keepKey]?.muted || latestSeatStates[keepKey]?.muted);
          }
          updateMicButtonUI();
        }
      } else if (currentSeatIndex !== -1) {
        // Kursi user dihapus oleh owner/admin (kick)
        cleanupLocalMicTrack();
        clearSeatOnDisconnect();
        currentSeatIndex = -1;
        isMicMuted = false;
        updateMicButtonUI();
      }
    }

    renderMicSeats(latestSeatsData);
  };
  roomSeatsRef.on("value", roomSeatsHandler, (err) => console.warn("Room seats error:", err.message));
}

function listenToRoomSeatStates(roomId) {
  roomSeatStatesRef = getRoomDb().ref(`rooms/${roomId}/seatStates`);
  roomSeatStatesHandler = async (snap) => {
    latestSeatStates = snap.val() || {};
    if (currentSeatIndex !== -1 && latestSeatStates[currentSeatIndex]?.muted && !isMicMuted) {
      isMicMuted = true;
      if (localAudioTrack) {
        try { await localAudioTrack.setEnabled(false); } catch (e) {}
      }
      updateMicButtonUI();
    }
    renderMicSeats(latestSeatsData);
  };
  roomSeatStatesRef.on("value", roomSeatStatesHandler, (err) => console.warn("Seat states error:", err.message));
}

function renderMicSeats(seatsData) {
  const grid = document.getElementById("seat-grid");
  if (!grid) return;
  grid.className = "seat-grid-container seats-" + currentSeatCount;
  grid.innerHTML = "";

  const uniqueSeats = buildUniqueSeatsMap(seatsData);
  const user = getRoomAuth().currentUser;
  const isOwner = Boolean(user && user.uid === currentRoomOwnerUid);

  for (let i = 0; i < currentSeatCount; i++) {
    const occ = uniqueSeats[String(i)];
    const st = latestSeatStates[i] || {};
    const seatEl = document.createElement("div");
    seatEl.className = "mic-seat" + (occ ? " occupied" : "");

    const avatarDiv = document.createElement("div");
    avatarDiv.className = "seat-avatar";

    const nameDiv = document.createElement("div");
    nameDiv.className = "seat-name";

    if (occ) {
      if (occ.avatar) {
        const img = document.createElement("img");
        img.src = occ.avatar;
        img.alt = occ.name || "User";
        img.style.cssText = "width:100%;height:100%;border-radius:50%;object-fit:cover;";
        avatarDiv.appendChild(img);
      } else {
        const span = document.createElement("span");
        span.textContent = (occ.name || "U")[0].toUpperCase();
        avatarDiv.appendChild(span);
      }
      const houseTag = occ.uid === currentRoomOwnerUid ? "🏠 " : "";
      const muteTag = (occ.muted || st.muted) ? " 🔇" : "";
      nameDiv.textContent = `${houseTag}${occ.name || "User"}${muteTag}`;

      seatEl.onclick = () => {
        selectedSeatIndex = i;
        selectedTargetUser = occ;
        if (isOwner) {
          openSeatActionModal(i, true);
        } else if (user && occ.uid === user.uid) {
          if (confirm("Turun dari kursi mic ini?")) leaveMicSeat();
        } else {
          openUserProfilePopup(occ);
        }
      };
    } else {
      const iconSpan = document.createElement("span");
      if (st.blocked) iconSpan.textContent = "⛔";
      else if (st.locked) iconSpan.textContent = "🔒";
      else iconSpan.textContent = "+";
      avatarDiv.appendChild(iconSpan);

      nameDiv.textContent = st.blocked ? "Ditutup" : st.locked ? "Terkunci" : `No. ${i + 1}`;
      seatEl.onclick = () => {
        selectedSeatIndex = i;
        if (isOwner) {
          openSeatActionModal(i, false);
        } else if (st.blocked) {
          alert("Kursi ini sedang ditutup oleh pemilik room.");
        } else if (st.locked) {
          alert("Kursi ini sedang dikunci oleh pemilik room.");
        } else if (currentMicMode !== "free") {
          alert("Mode mic saat ini memerlukan izin pemilik room.");
        } else {
          takeMicSeat(i);
        }
      };
    }

    seatEl.appendChild(avatarDiv);
    seatEl.appendChild(nameDiv);
    grid.appendChild(seatEl);
  }
}

function openSeatActionModal(idx, occupied) {
  const titleEl = document.getElementById("seat-action-title");
  if (titleEl) titleEl.textContent = "Kursi No. " + (idx + 1);
  document.getElementById("btn-seat-kick-mic")?.classList.toggle("hidden", !occupied);
  showRoomEl("seat-action-modal");
}

window.ownerSeatAction = async function(act) {
  hideRoomEl("seat-action-modal");
  if (!currentRoomId || selectedSeatIndex < 0) return;

  const idx = selectedSeatIndex;
  const occ = buildUniqueSeatsMap(latestSeatsData)[String(idx)];
  const st = latestSeatStates[idx] || {};
  const user = getRoomAuth().currentUser;

  try {
    if (act === "sit") {
      await takeMicSeat(idx);
      return;
    }
    if (act === "kick") {
      if (occ && user && occ.uid === user.uid) {
        await leaveMicSeat();
      } else {
        await getRoomDb().ref(`rooms/${currentRoomId}/seats/${idx}`).remove();
      }
      return;
    }
    if (act === "lock") {
      await getRoomDb().ref(`rooms/${currentRoomId}/seatStates/${idx}/locked`).set(!st.locked);
      return;
    }
    if (act === "block") {
      const nextBlocked = !st.blocked;
      await getRoomDb().ref(`rooms/${currentRoomId}/seatStates/${idx}/blocked`).set(nextBlocked);
      if (nextBlocked && occ) {
        await getRoomDb().ref(`rooms/${currentRoomId}/seats/${idx}`).remove();
      }
      return;
    }
    if (act === "mute") {
      const nextMuted = !st.muted;
      await getRoomDb().ref(`rooms/${currentRoomId}/seatStates/${idx}/muted`).set(nextMuted);
      if (occ) {
        await getRoomDb().ref(`rooms/${currentRoomId}/seats/${idx}/muted`).set(nextMuted);
      }
      return;
    }
    if (act === "invite") {
      await sendSystemRoomChat(currentRoomId, `mengundang pendengar naik ke Kursi No. ${idx + 1}.`, false);
    }
  } catch (err) {
    alert("Aksi kursi gagal: " + err.message);
  }
};

function cleanupLocalMicTrack() {
  if (localAudioTrack) {
    try { localAudioTrack.stop(); localAudioTrack.close(); } catch (e) {}
    localAudioTrack = null;
  }
  if (rtcClient && isAgoraJoined) {
    rtcClient.unpublish().catch(() => {});
    rtcClient.setClientRole("audience").catch(() => {});
  }
}

async function takeMicSeat(seatIndex) {
  const user = getRoomAuth().currentUser;
  if (!user || !currentRoomId || isTakingSeat) return;

  isTakingSeat = true;
  const targetRoomId = currentRoomId;

  try {
    const p = await getCurrentRoomUserProfile(user.uid);
    if (currentRoomId !== targetRoomId) return;

    const isSeatMuted = Boolean(latestSeatStates[seatIndex]?.muted);
    const updates = {};

    // Hapus semua kursi lama milik UID ini agar tidak pernah dobel
    Object.entries(latestSeatsData || {}).forEach(([k, occ]) => {
      if (occ && occ.uid === user.uid && String(k) !== String(seatIndex)) {
        updates[k] = null;
      }
    });
    if (currentSeatIndex !== -1 && currentSeatIndex !== seatIndex) {
      updates[String(currentSeatIndex)] = null;
    }

    updates[String(seatIndex)] = {
      uid: user.uid,
      pantalkId: p.pantalkId,
      name: p.name,
      avatar: p.avatar,
      muted: isSeatMuted,
      joinedAt: Date.now()
    };

    await getRoomDb().ref(`rooms/${targetRoomId}/seats`).update(updates);
    if (currentRoomId !== targetRoomId) return;

    currentSeatIndex = seatIndex;
    isMicMuted = isSeatMuted;
    bindSeatOnDisconnect(targetRoomId, seatIndex);
    updateMicButtonUI();

    if (rtcClient && isAgoraJoined && window.AgoraRTC) {
      try {
        await rtcClient.setClientRole("host");
        if (!localAudioTrack) {
          localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack({ encoderConfig: "speech_low_latency" });
          await localAudioTrack.setEnabled(!isMicMuted);
          await rtcClient.publish([localAudioTrack]);
        } else {
          await localAudioTrack.setEnabled(!isMicMuted);
        }
      } catch (audioErr) {
        console.warn("Mikrofon Agora belum aktif:", audioErr.message);
      }
    } else {
      console.warn("Agora belum terhubung (periksa Token Server) — kursi tetap sinkron di Firebase.");
    }
  } catch (err) {
    alert("Gagal naik ke kursi mic: " + err.message);
  } finally {
    isTakingSeat = false;
  }
}

async function leaveMicSeat() {
  if (isLeavingSeat) return;
  isLeavingSeat = true;

  try {
    cleanupLocalMicTrack();
    clearSeatOnDisconnect();

    const user = getRoomAuth().currentUser;
    const roomIdToClear = currentRoomId;
    const seatToClear = currentSeatIndex;
    currentSeatIndex = -1;
    isMicMuted = false;
    updateMicButtonUI();

    if (roomIdToClear) {
      const updates = {};
      if (seatToClear !== -1) updates[String(seatToClear)] = null;
      if (user) {
        Object.entries(latestSeatsData || {}).forEach(([k, occ]) => {
          if (occ && occ.uid === user.uid) updates[k] = null;
        });
      }
      if (Object.keys(updates).length) {
        try {
          await getRoomDb().ref(`rooms/${roomIdToClear}/seats`).update(updates);
        } catch (e) {}
      }
    }
  } finally {
    isLeavingSeat = false;
  }
}

window.toggleRoomMic = async function() {
  if (currentSeatIndex === -1 || !currentRoomId) return;
  if (isMicMuted && latestSeatStates[currentSeatIndex]?.muted) {
    alert("Mikrofon pada kursi ini sedang di-mute oleh pemilik room.");
    return;
  }

  isMicMuted = !isMicMuted;

  if (!isMicMuted && !localAudioTrack && rtcClient && isAgoraJoined && window.AgoraRTC) {
    try {
      await rtcClient.setClientRole("host");
      localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack({ encoderConfig: "speech_low_latency" });
      await rtcClient.publish([localAudioTrack]);
    } catch (audioErr) {
      isMicMuted = true;
      console.warn("Mikrofon Agora belum aktif:", audioErr.message);
      alert("Gagal mengaktifkan mikrofon: " + audioErr.message);
    }
  } else if (localAudioTrack) {
    try { await localAudioTrack.setEnabled(!isMicMuted); } catch (e) {}
  }

  updateMicButtonUI();
  try {
    await getRoomDb().ref(`rooms/${currentRoomId}/seats/${currentSeatIndex}/muted`).set(isMicMuted);
  } catch (e) {}
};

window.toggleRoomSpeaker = function() {
  isSpeakerMuted = !isSpeakerMuted;
  const spkBtn = document.getElementById("btn-room-speaker");
  if (spkBtn) spkBtn.innerText = isSpeakerMuted ? "🔇" : "🔊";

  if (rtcClient && Array.isArray(rtcClient.remoteUsers)) {
    rtcClient.remoteUsers.forEach((u) => {
      if (u.audioTrack) {
        try {
          if (isSpeakerMuted) u.audioTrack.stop();
          else u.audioTrack.play();
        } catch (e) {}
      }
    });
  }
};

// POPUP PROFIL USER LAIN
window.openUserProfilePopup = function(u) {
  selectedTargetUser = u;
  const avatarEl = document.getElementById("uc-avatar");
  if (avatarEl) avatarEl.src = u.avatar || DEFAULT_AVATAR;
  const nameEl = document.getElementById("uc-name");
  if (nameEl) nameEl.textContent = u.name || "User";
  const idEl = document.getElementById("uc-id");
  if (idEl) idEl.textContent = "ID: " + (u.pantalkId || "100001");
  hideRoomEl("uc-warn-menu");
  hideRoomEl("uc-more-menu");
  showRoomEl("user-profile-popup");
};

window.tagUserInChat = function() {
  const input = document.getElementById("room-chat-input");
  if (input && selectedTargetUser) input.value = `@${selectedTargetUser.name} ` + input.value;
  hideRoomEl("user-profile-popup");
};

window.toggleWarnMenu = () => document.getElementById("uc-warn-menu")?.classList.toggle("hidden");
window.toggleMoreMenu = () => document.getElementById("uc-more-menu")?.classList.toggle("hidden");

window.moderateRoomUser = async (act) => {
  hideRoomEl("user-profile-popup");
  if (!currentRoomId || !selectedTargetUser) return;
  if (act === "kick" || act === "ban") {
    const updates = {};
    Object.entries(latestSeatsData || {}).forEach(([k, v]) => {
      if (v && v.uid === selectedTargetUser.uid) updates[k] = null;
    });
    if (Object.keys(updates).length) {
      try { await getRoomDb().ref(`rooms/${currentRoomId}/seats`).update(updates); } catch (e) {}
    }
    alert(act === "ban" ? "User di-banned dari room ini." : "User diturunkan dari kursi.");
  }
};

window.moreUserAction = (act) => {
  alert("Berhasil: " + act);
  hideRoomEl("user-profile-popup");
};

// HEADER MODALS & PENGATURAN ROOM
window.openRoomExitModal = () => showRoomEl("room-exit-modal");
window.openRoomShareModal = () => showRoomEl("room-share-modal");

window.openRoomSettingsModal = () => {
  const nameInput = document.getElementById("setting-room-name");
  if (nameInput) nameInput.value = document.getElementById("active-room-title")?.innerText || "";
  highlightSettingsButtons();
  showRoomEl("room-settings-modal");
};

function highlightSettingsButtons() {
  const modal = document.getElementById("room-settings-modal");
  if (!modal) return;
  modal.querySelectorAll(".seg-btn").forEach((btn) => {
    const attr = btn.getAttribute("onclick") || "";
    if (attr.includes("setRoomSeatCount(")) {
      btn.classList.toggle("active", attr.includes(`(${currentSeatCount})`));
    } else if (attr.includes("setRoomMicMode(")) {
      btn.classList.toggle("active", attr.includes(`('${currentMicMode}')`));
    }
  });
}

window.shareRoomLink = (t) => {
  const url = window.location.href;
  if (t === "copy") navigator.clipboard?.writeText(url);
  else if (t === "wa") window.open(`https://wa.me/?text=${encodeURIComponent(url)}`, "_blank");
  else if (t === "fb") window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, "_blank");
  alert("Tautan ruangan disiapkan untuk: " + t.toUpperCase());
  hideRoomEl("room-share-modal");
};

window.setRoomSeatCount = (n) => {
  const count = Number(n);
  if (![8, 12, 20].includes(count)) return;
  currentSeatCount = count;
  highlightSettingsButtons();
  renderMicSeats(latestSeatsData);
};

window.setRoomMicMode = (m) => {
  currentMicMode = m;
  highlightSettingsButtons();
};

window.addRoomAdminById = () => {
  const val = (document.getElementById("setting-admin-id")?.value || "").trim();
  if (!val) return alert("Masukkan ID user terlebih dahulu.");
  alert("Admin ditambahkan untuk ID: " + val);
};

window.saveRoomSettings = async () => {
  const newName = (document.getElementById("setting-room-name")?.value || "").trim();
  if (newName) {
    const titleEl = document.getElementById("active-room-title");
    if (titleEl) titleEl.innerText = newName;
  }
  if (currentRoomId) {
    try {
      const updates = {
        seatCount: currentSeatCount,
        micMode: currentMicMode,
        updatedAt: Date.now()
      };
      if (newName) updates.title = newName;
      await getRoomDb().ref(`rooms/${currentRoomId}/info`).update(updates);
    } catch (err) {
      alert("Gagal menyimpan pengaturan room: " + err.message);
    }
  }
  hideRoomEl("room-settings-modal");
};

// CHAT ROOM (XSS-Safe + Anti-Spam Join)
function bindRoomChatForm() {
  const form = document.getElementById("room-chat-form");
  if (!form || form.dataset.bound === "1") return;
  form.dataset.bound = "1";

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("room-chat-input");
    const user = getRoomAuth().currentUser;
    const text = (input?.value || "").trim();
    if (!text || !user || !currentRoomId) return;

    input.value = "";
    try {
      const p = await getCurrentRoomUserProfile(user.uid);
      await getRoomDb().ref(`rooms/${currentRoomId}/messages`).push({
        sender: p.name,
        text,
        timestamp: Date.now()
      });
    } catch (err) {
      console.warn("Gagal mengirim pesan room:", err.message);
    }
  });
}

function listenToRoomChat(roomId) {
  const box = document.getElementById("room-chat-box");
  roomChatRef = getRoomDb().ref(`rooms/${roomId}/messages`).limitToLast(40);
  roomChatHandler = (snap) => {
    if (!box) return;
    box.innerHTML = "";
    snap.forEach((c) => {
      const m = c.val() || {};
      const div = document.createElement("div");
      div.style.cssText = m.isSystem
        ? "margin-bottom:5px;font-size:12px;color:#94a3b8;font-style:italic;"
        : "margin-bottom:5px;font-size:12.5px;";
      const senderEl = document.createElement("b");
      senderEl.textContent = (m.sender || "User") + ": ";
      div.appendChild(senderEl);
      div.appendChild(document.createTextNode(String(m.text || "")));
      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  };
  roomChatRef.on("value", roomChatHandler, (err) => console.warn("Room chat error:", err.message));
}

async function shouldSendJoinLog(roomId, uid, fullMessageText) {
  const key = `pt_join_log_${roomId}_${uid}`;
  try {
    const lastTs = Number(sessionStorage.getItem(key) || 0);
    if (lastTs && Date.now() - lastTs < JOIN_LOG_COOLDOWN_MS) {
      return false;
    }
  } catch (e) {}

  try {
    const lastSnap = await getRoomDb().ref(`rooms/${roomId}/messages`).limitToLast(1).once("value");
    let isDuplicateTail = false;
    lastSnap.forEach((child) => {
      const m = child.val() || {};
      if (m.isSystem && m.sender === "Sistem" && String(m.text || "") === fullMessageText) {
        isDuplicateTail = true;
      }
    });
    if (isDuplicateTail) return false;
  } catch (e) {}

  return true;
}

async function sendSystemRoomChat(roomId, text, isJoinLog = false) {
  const user = getRoomAuth().currentUser;
  if (!user || !roomId) return;
  try {
    const p = await getCurrentRoomUserProfile(user.uid);
    const fullText = `${p.name} ${text}`;

    if (isJoinLog) {
      const allowed = await shouldSendJoinLog(roomId, user.uid, fullText);
      if (!allowed || currentRoomId !== roomId) return;
      try {
        sessionStorage.setItem(`pt_join_log_${roomId}_${user.uid}`, String(Date.now()));
      } catch (e) {}
    }

    await getRoomDb().ref(`rooms/${roomId}/messages`).push({
      sender: "Sistem",
      text: fullText,
      isSystem: true,
      timestamp: Date.now()
    });
  } catch (e) {}
}

// GIFT & COMBO (Dikosongkan sementara)
window.openGiftDrawer = function() {
  safeCloseSheets();
  renderGiftGrid6x2();
  renderComboDropdown();
  showRoomEl("gift-drawer");
};

window.switchGiftCategory = function(cat, btn) {
  currentGiftCategory = cat;
  currentComboVal = 1;
  document.querySelectorAll(".gift-cat-tab").forEach((b) => b.classList.remove("active"));
  btn?.classList.add("active");
  renderGiftGrid6x2();
  renderComboDropdown();
};

function renderGiftGrid6x2() {
  const grid = document.getElementById("gift-grid-6x2");
  if (grid) grid.innerHTML = "";
}

function renderComboDropdown() {
  const dd = document.getElementById("combo-dropdown");
  if (dd) dd.innerHTML = "";
}

window.toggleComboMenu = () => document.getElementById("combo-dropdown")?.classList.toggle("hidden");
window.selectCombo = () => {};
window.sendComboGift = function() {};

// EXTRA BOX, AMPAO (Tanpa koin sementara) & GAME (Kosong sementara)
window.openRoomExtraBox = () => { safeCloseSheets(); showRoomEl("extra-box-drawer"); };
window.openRoomInboxNotice = () => alert("Pesan & Notifikasi DM dibuka.");

window.openAmpaoModal = () => {
  safeCloseSheets();
  window.switchAmpaoType("normal");
  showRoomEl("ampao-modal");
};

window.switchAmpaoType = function(type) {
  currentAmpaoType = type;
  document.getElementById("ampao-tab-normal")?.classList.toggle("active", type === "normal");
  document.getElementById("ampao-tab-global")?.classList.toggle("active", type === "global");
  const amtGrid = document.getElementById("ampao-amount-grid");
  if (amtGrid) amtGrid.innerHTML = "";
  const splitGrp = document.getElementById("ampao-split-group");
  if (splitGrp) splitGrp.classList.toggle("hidden", type === "global");
  const splitGrid = document.getElementById("ampao-split-grid");
  if (splitGrid) splitGrid.innerHTML = "";
};

window.selectAmpaoTimer = (t, btn) => {
  selectedAmpaoTimer = t;
  btn?.parentElement?.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
  btn?.classList.add("active");
};

window.sendAmpaoNow = () => {
  alert("Sistem koin / ampao belum diaktifkan.");
  hideRoomEl("ampao-modal");
};

window.openGameDrawer = () => { safeCloseSheets(); showRoomEl("game-drawer"); };
window.launchMiniGame = (title, url) => {
  safeCloseSheets();
  const tEl = document.getElementById("iframe-game-title");
  if (tEl) tEl.innerText = title || "Mini-Game";
  const frame = document.getElementById("mini-game-frame");
  if (frame) frame.src = url || "about:blank";
  showRoomEl("game-iframe-box");
};
window.closeMiniGame = () => {
  hideRoomEl("game-iframe-box");
  const frame = document.getElementById("mini-game-frame");
  if (frame) frame.src = "about:blank";
};

function initVoiceRoomModule() {
  bindRoomChatForm();
  const grid = document.getElementById("seat-grid");
  if (grid && grid.children.length === 0) renderMicSeats({});
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initVoiceRoomModule);
} else {
  initVoiceRoomModule();
}
