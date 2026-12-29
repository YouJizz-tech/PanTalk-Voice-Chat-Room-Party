// =========================================================
// KONFIGURASI VOICE ROOM & AGORA
// =========================================================
const AGORA_APP_ID = "71ee24be956841b0a86769748c771051";
const AGORA_TOKEN = null;            // Isi token manual jika uji coba
const AGORA_TOKEN_SERVER_URL = "";   // Isi URL Token Server jika sudah siap
const DEFAULT_SEAT_COUNT = 8;
const DEFAULT_AVATAR = "assets/logo-pantalk.jpg";
const DEFAULT_ROOM_PHOTO = "assets/theme-default.jpg";
const JOIN_LOG_COOLDOWN_MS = 10 * 60 * 1000; // Cooldown 10 menit anti-spam log bergabung
const FLOAT_PERM_KEY = "pantalk_float_perm";

// Opsional: isi Firebase UID pemilik/admin resmi untuk "official-party-01"
// Contoh: const OFFICIAL_ROOM_OWNER_UIDS = ["uidFirebaseKamuDiSini"];
const OFFICIAL_ROOM_OWNER_UIDS = [];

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
let currentRoomAdmins = {};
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
let pendingFullMessageSwitch = false;

// Referensi listener Firebase agar bersih saat keluar room
let roomSeatsRef = null;
let roomSeatsHandler = null;
let roomSeatStatesRef = null;
let roomSeatStatesHandler = null;
let roomChatRef = null;
let roomChatHandler = null;
let roomInfoRef = null;
let roomInfoHandler = null;
let roomAdminsRef = null;
let roomAdminsHandler = null;

function getRoomDb() {
  return typeof db !== "undefined" ? db : firebase.database();
}

function getRoomAuth() {
  return typeof auth !== "undefined" ? auth : firebase.auth();
}

function getRoomI18n() {
  if (typeof window.getI18n === "function") return window.getI18n();
  return {
    loginReqAlert: "Silakan login terlebih dahulu!",
    seatModalTitle: "Kursi No.",
    seatInvite: "Undang",
    seatLock: "Tutup Mic",
    seatUnlock: "Buka Mic",
    seatMute: "Matikan Mic",
    seatUnmute: "Nyalakan Mic",
    seatSit: "Naik Sendiri",
    seatKick: "Kick",
    seatBlock: "Blocked",
    seatUnblock: "Unblock",
    seatEmpty: "No.",
    seatLocked: "Terkunci",
    seatBlocked: "Ditutup",
    seatConfirmLeave: "Turun dari kursi mic ini?",
    seatBlockedAlert: "Kursi ini sedang ditutup oleh pemilik room.",
    seatLockedAlert: "Kursi ini sedang dikunci oleh pemilik room.",
    seatInviteOnlyAlert: "Mode mic saat ini memerlukan izin pemilik room.",
    seatMutedByOwner: "Mikrofon pada kursi ini sedang di-mute oleh pemilik room."
  };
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
  ["gift-drawer", "game-drawer", "extra-box-drawer", "room-settings-modal", "room-share-modal", "seat-action-modal", "room-message-sheet"].forEach(hideRoomEl);
}

function isCurrentRoomOwner() {
  const user = getRoomAuth().currentUser;
  if (!user) return false;
  if (currentRoomId === "official-party-01" && OFFICIAL_ROOM_OWNER_UIDS.includes(user.uid)) return true;
  if (currentRoomOwnerUid && user.uid === currentRoomOwnerUid) return true;
  if (currentRoomAdmins && currentRoomAdmins[user.uid]) return true;
  if (currentRoomId && currentRoomId !== "official-party-01") {
    const myPantalkId = (window.activeUserProfile && window.activeUserProfile.pantalkId)
      || (cachedUserProfile && cachedUserProfile.pantalkId);
    if (currentRoomOwnerId && myPantalkId && String(myPantalkId) === String(currentRoomOwnerId)) {
      return true;
    }
  }
  return false;
}

function isUserOwnerBadge(occ) {
  if (!occ || !occ.uid) return false;
  if (currentRoomId === "official-party-01" && OFFICIAL_ROOM_OWNER_UIDS.includes(occ.uid)) return true;
  if (currentRoomOwnerUid && occ.uid === currentRoomOwnerUid) return true;
  return false;
}

function updateFollowButtonVisibility() {
  const btn = document.getElementById("btn-follow-room");
  if (!btn) return;
  const alreadyFollowed = typeof window.isRoomFollowed === "function" && currentRoomId && window.isRoomFollowed(currentRoomId);
  const shouldHide = isCurrentRoomOwner() || alreadyFollowed;
  btn.classList.toggle("hidden", shouldHide);
  btn.style.display = shouldHide ? "none" : "";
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

window.refreshRoomLocale = function() {
  renderMicSeats(latestSeatsData);
  const modal = document.getElementById("seat-action-modal");
  if (modal && !modal.classList.contains("hidden") && selectedSeatIndex >= 0) {
    const unique = buildUniqueSeatsMap(latestSeatsData);
    updateSeatActionModalContent(selectedSeatIndex, Boolean(unique[String(selectedSeatIndex)]));
  }
};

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
  if (roomAdminsRef && roomAdminsHandler) roomAdminsRef.off("value", roomAdminsHandler);
  roomSeatsRef = roomSeatsHandler = null;
  roomSeatStatesRef = roomSeatStatesHandler = null;
  roomChatRef = roomChatHandler = null;
  roomInfoRef = roomInfoHandler = null;
  roomAdminsRef = roomAdminsHandler = null;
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
  if (!user) return alert(getRoomI18n().loginReqAlert);

  if (currentRoomId === roomId) {
    isRoomBackgrounded = false;
    hideRoomEl("floating-room-bubble");
    hideRoomEl("screen-main");
    showRoomEl("screen-room");
    updateFollowButtonVisibility();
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
    hideRoomEl("floating-room-bubble");

    currentRoomId = roomId;
    currentRoomOwnerUid = ownerUid || user.uid;
    currentRoomOwnerId = ownerId || roomId;
    currentRoomAdmins = {};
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

    hideRoomEl("screen-main");
    showRoomEl("screen-room");
    updateFollowButtonVisibility();
    updateMicButtonUI();
    renderMicSeats({});

    await getCurrentRoomUserProfile(user.uid);
    if (currentRoomId !== roomId) return;
    updateFollowButtonVisibility();

    listenToRoomInfo(roomId);
    listenToRoomAdmins(roomId);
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

// ========================================================
// SIMPAN RUANGAN & JENDELA MENGAMBANG BULAT
// ========================================================
function showFloatingBubble() {
  const bubble = document.getElementById("floating-room-bubble");
  const avatar = document.getElementById("floating-room-avatar");
  if (!bubble || !currentRoomId) return;
  if (avatar) {
    avatar.src = document.getElementById("active-room-photo")?.src || DEFAULT_ROOM_PHOTO;
  }
  bubble.classList.remove("hidden");
}

function minimizeRoomToLobby(showBubble) {
  isRoomBackgrounded = true;
  safeCloseSheets();
  hideRoomEl("room-exit-modal");
  hideRoomEl("float-permission-modal");
  hideRoomEl("screen-room");
  showRoomEl("screen-main");
  if (showBubble && currentRoomId) showFloatingBubble();
  else hideRoomEl("floating-room-bubble");

  if (pendingFullMessageSwitch) {
    pendingFullMessageSwitch = false;
    if (typeof window.switchLobbyTab === "function") window.switchLobbyTab("message");
  }
}

window.keepRoomBackground = function() {
  hideRoomEl("room-exit-modal");
  if (!currentRoomId) return;
  let granted = false;
  try {
    granted = localStorage.getItem(FLOAT_PERM_KEY) === "granted";
  } catch (e) {}

  if (granted) {
    minimizeRoomToLobby(true);
  } else {
    showRoomEl("float-permission-modal");
  }
};

window.confirmFloatingPermission = function(allowed) {
  hideRoomEl("float-permission-modal");
  if (allowed) {
    try { localStorage.setItem(FLOAT_PERM_KEY, "granted"); } catch (e) {}
    minimizeRoomToLobby(true);
  } else {
    minimizeRoomToLobby(false);
  }
};

window.returnToBackgroundRoom = function() {
  if (!currentRoomId) return;
  isRoomBackgrounded = false;
  hideRoomEl("floating-room-bubble");
  hideRoomEl("screen-main");
  showRoomEl("screen-room");
  updateFollowButtonVisibility();
  updateMicButtonUI();
  renderMicSeats(latestSeatsData);
};

window.leaveVoiceRoom = async function() {
  hideRoomEl("room-exit-modal");
  hideRoomEl("float-permission-modal");
  hideRoomEl("floating-room-bubble");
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
  pendingFullMessageSwitch = false;
  detachRoomListeners();
  currentRoomId = null;
  currentRoomOwnerUid = null;
  currentRoomAdmins = {};
  currentSeatIndex = -1;
  latestSeatsData = {};
  latestSeatStates = {};
  cachedUserProfile = null;
  updateMicButtonUI();
  hideRoomEl("screen-room");
  showRoomEl("screen-main");
};

function bindFloatingBubbleDrag() {
  const bubble = document.getElementById("floating-room-bubble");
  const closeBtn = document.getElementById("floating-room-close-x");
  if (!bubble || bubble.dataset.bound === "1") return;
  bubble.dataset.bound = "1";

  if (closeBtn) {
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      window.leaveVoiceRoom();
    });
  }

  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  const getPoint = (e) => (e.touches && e.touches[0]) ? e.touches[0] : e;

  const onStart = (e) => {
    if (e.target === closeBtn) return;
    const pt = getPoint(e);
    const rect = bubble.getBoundingClientRect();
    dragging = true;
    moved = false;
    startX = pt.clientX;
    startY = pt.clientY;
    origLeft = rect.left;
    origTop = rect.top;
    bubble.style.right = "auto";
    bubble.style.bottom = "auto";
    bubble.style.left = origLeft + "px";
    bubble.style.top = origTop + "px";
  };

  const onMove = (e) => {
    if (!dragging) return;
    const pt = getPoint(e);
    const dx = pt.clientX - startX;
    const dy = pt.clientY - startY;
    if (Math.abs(dx) > 7 || Math.abs(dy) > 7) moved = true;
    const maxL = Math.max(8, window.innerWidth - bubble.offsetWidth - 8);
    const maxT = Math.max(8, window.innerHeight - bubble.offsetHeight - 8);
    const nextL = Math.max(8, Math.min(maxL, origLeft + dx));
    const nextT = Math.max(8, Math.min(maxT, origTop + dy));
    bubble.style.left = nextL + "px";
    bubble.style.top = nextT + "px";
    if (moved && e.cancelable) e.preventDefault();
  };

  const onEnd = () => {
    if (!dragging) return;
    dragging = false;
    if (!moved) window.returnToBackgroundRoom();
  };

  bubble.addEventListener("touchstart", onStart, { passive: true });
  bubble.addEventListener("touchmove", onMove, { passive: false });
  bubble.addEventListener("touchend", onEnd);
  bubble.addEventListener("mousedown", onStart);
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onEnd);
}

window.followCurrentRoom = function() {
  if (isCurrentRoomOwner()) return;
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
  updateFollowButtonVisibility();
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
      const floatImg = document.getElementById("floating-room-avatar");
      if (floatImg) floatImg.src = info.photo;
    }
    if (info.ownerUid && info.ownerUid !== currentRoomOwnerUid) {
      currentRoomOwnerUid = info.ownerUid;
    }
    const nextCount = Number(info.seatCount);
    if ([8, 12, 20].includes(nextCount) && nextCount !== currentSeatCount) {
      currentSeatCount = nextCount;
    }
    if (info.micMode) {
      currentMicMode = info.micMode;
    }
    updateFollowButtonVisibility();
    renderMicSeats(latestSeatsData);
  };
  roomInfoRef.on("value", roomInfoHandler, (err) => console.warn("Room info error:", err.message));
}

function listenToRoomAdmins(roomId) {
  roomAdminsRef = getRoomDb().ref(`rooms/${roomId}/admins`);
  roomAdminsHandler = (snap) => {
    currentRoomAdmins = snap.val() || {};
    updateFollowButtonVisibility();
    renderMicSeats(latestSeatsData);
  };
  roomAdminsRef.on("value", roomAdminsHandler, () => {});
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

  const t = getRoomI18n();
  const uniqueSeats = buildUniqueSeatsMap(seatsData);
  const user = getRoomAuth().currentUser;
  const isOwner = isCurrentRoomOwner();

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
      const houseTag = isUserOwnerBadge(occ) ? "🏠 " : "";
      const muteTag = (occ.muted || st.muted) ? " 🔇" : "";
      nameDiv.textContent = `${houseTag}${occ.name || "User"}${muteTag}`;

      seatEl.onclick = () => {
        selectedSeatIndex = i;
        selectedTargetUser = occ;
        if (isOwner) {
          openSeatActionModal(i, true);
        } else if (user && occ.uid === user.uid) {
          if (confirm(t.seatConfirmLeave)) leaveMicSeat();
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

      nameDiv.textContent = st.blocked ? t.seatBlocked : st.locked ? t.seatLocked : `${t.seatEmpty} ${i + 1}`;
      seatEl.onclick = () => {
        selectedSeatIndex = i;
        if (isOwner) {
          openSeatActionModal(i, false);
        } else if (st.blocked) {
          alert(t.seatBlockedAlert);
        } else if (st.locked) {
          alert(t.seatLockedAlert);
        } else if (currentMicMode !== "free") {
          alert(t.seatInviteOnlyAlert);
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

function updateSeatActionModalContent(idx, occupied) {
  const t = getRoomI18n();
  const st = latestSeatStates[idx] || {};

  const titleEl = document.getElementById("seat-action-title");
  if (titleEl) titleEl.textContent = `${t.seatModalTitle} ${idx + 1}`;

  const invBtn = document.getElementById("seat-act-invite");
  if (invBtn) invBtn.textContent = `📩 ${t.seatInvite}`;

  const lockBtn = document.getElementById("seat-act-lock");
  if (lockBtn) lockBtn.textContent = st.locked ? `🔓 ${t.seatUnlock}` : `🔒 ${t.seatLock}`;

  const muteBtn = document.getElementById("seat-act-mute");
  if (muteBtn) muteBtn.textContent = st.muted ? `🎙️ ${t.seatUnmute}` : `🔇 ${t.seatMute}`;

  const sitBtn = document.getElementById("seat-act-sit");
  if (sitBtn) sitBtn.textContent = `🎙️ ${t.seatSit}`;

  const kickBtn = document.getElementById("seat-act-kick");
  if (kickBtn) {
    kickBtn.textContent = `⬇️ ${t.seatKick}`;
    kickBtn.disabled = !occupied;
  }

  const blockBtn = document.getElementById("seat-act-block");
  if (blockBtn) blockBtn.textContent = st.blocked ? `✅ ${t.seatUnblock}` : `⛔ ${t.seatBlock}`;
}

function openSeatActionModal(idx, occupied) {
  updateSeatActionModalContent(idx, occupied);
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
      if (!occ) return;
      if (user && occ.uid === user.uid) {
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
    alert(getRoomI18n().seatMutedByOwner);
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

// CHAT ROOM (XSS-Safe + Anti-Spam Join + Dedupe Beruntun)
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
        senderUid: user.uid,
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
    let prevSysText = "";
    snap.forEach((c) => {
      const m = c.val() || {};
      const txt = String(m.text || "");
      const isSys = Boolean(m.isSystem || m.sender === "Sistem");

      // Hindari menampilkan baris log sistem kembar beruntun
      if (isSys && txt === prevSysText) return;
      prevSysText = isSys ? txt : "";

      const div = document.createElement("div");
      div.style.cssText = isSys
        ? "margin-bottom:5px;font-size:12px;color:#94a3b8;font-style:italic;"
        : "margin-bottom:5px;font-size:12.5px;";
      const senderEl = document.createElement("b");
      senderEl.textContent = (m.sender || "User") + ": ";
      div.appendChild(senderEl);
      div.appendChild(document.createTextNode(txt));
      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  };
  roomChatRef.on("value", roomChatHandler, (err) => console.warn("Room chat error:", err.message));
}

async function shouldSendJoinLog(roomId, uid, fullMessageText) {
  const key = `pt_join_log_${roomId}_${uid}`;
  try {
    const lastTs = Number(localStorage.getItem(key) || 0);
    if (lastTs && Date.now() - lastTs < JOIN_LOG_COOLDOWN_MS) {
      return false;
    }
  } catch (e) {}

  try {
    const lastSnap = await getRoomDb().ref(`rooms/${roomId}/messages`).limitToLast(20).once("value");
    let existsRecent = false;
    const now = Date.now();
    lastSnap.forEach((child) => {
      const m = child.val() || {};
      const isSameText = String(m.text || "").trim() === fullMessageText;
      const isRecent = !m.timestamp || (now - Number(m.timestamp)) < JOIN_LOG_COOLDOWN_MS;
      if ((m.isSystem || m.sender === "Sistem") && (m.senderUid === uid || isSameText) && isRecent) {
        existsRecent = true;
      }
    });
    if (existsRecent) return false;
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
        localStorage.setItem(`pt_join_log_${roomId}_${user.uid}`, String(Date.now()));
      } catch (e) {}
    }

    await getRoomDb().ref(`rooms/${roomId}/messages`).push({
      sender: "Sistem",
      senderUid: user.uid,
      text: fullText,
      isSystem: true,
      timestamp: Date.now()
    });
  } catch (e) {}
}

// MESSAGE SETENGAH LAYAR DI DALAM ROOM
window.openRoomInboxNotice = () => {
  safeCloseSheets();
  showRoomEl("room-message-sheet");
};

window.openFullMessageFromRoom = () => {
  hideRoomEl("room-message-sheet");
  pendingFullMessageSwitch = true;
  window.keepRoomBackground();
};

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

// EXTRA BOX, AMPAO & GAME (Kosong sementara)
window.openRoomExtraBox = () => { safeCloseSheets(); showRoomEl("extra-box-drawer"); };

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
  bindFloatingBubbleDrag();
  const grid = document.getElementById("seat-grid");
  if (grid && grid.children.length === 0) renderMicSeats({});
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initVoiceRoomModule);
} else {
  initVoiceRoomModule();
}
