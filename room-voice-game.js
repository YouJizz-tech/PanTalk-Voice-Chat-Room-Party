const AGORA_APP_ID = "71ee24be956841b0a86769748c771051";
const AGORA_TOKEN = null;

let rtcClient = null;
let localAudioTrack = null;
let currentRoomId = null;
let currentSeatIndex = -1;
let isMicMuted = false;
let roomSeatsListener = null;
let roomChatListener = null;

// 1. Inisialisasi Agora RTC Client (Mode Live Audio)
function initAgoraClient() {
  if (!rtcClient && window.AgoraRTC) {
    rtcClient = AgoraRTC.createClient({ mode: "live", codec: "vp8" });
    rtcClient.setClientRole("audience");

    rtcClient.on("user-published", async (user, mediaType) => {
      await rtcClient.subscribe(user, mediaType);
      if (mediaType === "audio") {
        user.audioTrack.play();
      }
    });
  }
}

// 2. Masuk ke dalam Voice Room (Membuka screen-room)
window.joinVoiceRoom = async function(roomId, roomTitle) {
  const user = firebase.auth().currentUser;
  if (!user) return alert("Silakan login terlebih dahulu!");

  currentRoomId = roomId;
  currentSeatIndex = -1;
  isMicMuted = false;

  const titleEl = document.getElementById("active-room-title");
  const idEl = document.getElementById("active-room-id");
  if (titleEl) titleEl.innerText = roomTitle || "PanTalk Party Room";
  if (idEl) idEl.innerText = "ID Room: " + roomId;

  // Pindah layar dari Beranda (screen-main) ke Ruang Suara (screen-room)
  const mainScreen = document.getElementById("screen-main");
  const roomScreen = document.getElementById("screen-room");
  if (mainScreen) {
    mainScreen.classList.add("hidden");
    mainScreen.classList.remove("active");
  }
  if (roomScreen) {
    roomScreen.classList.remove("hidden");
    roomScreen.classList.add("active");
  }

  updateRoomMicButton(false, false);
  initAgoraClient();

  try {
    if (rtcClient) {
      await rtcClient.setClientRole("audience");
      await rtcClient.join(AGORA_APP_ID, roomId, AGORA_TOKEN, user.uid);
    }
  } catch (err) {
    console.warn("Agora RTC Info:", err.message);
  }

  listenToRoomSeats(roomId);
  listenToRoomChat(roomId);
  sendSystemRoomChat(roomId, "bergabung ke dalam ruang suara.");
};

// 3. Keluar dari Voice Room & Kembali ke Beranda
window.leaveVoiceRoom = async function() {
  if (currentRoomId && currentSeatIndex !== -1) {
    await leaveMicSeat();
  }

  if (rtcClient) {
    try {
      await rtcClient.leave();
    } catch (e) {}
  }

  if (roomSeatsListener && currentRoomId) {
    firebase.database().ref(`rooms/${currentRoomId}/seats`).off("value", roomSeatsListener);
  }
  if (roomChatListener && currentRoomId) {
    firebase.database().ref(`rooms/${currentRoomId}/messages`).off("value", roomChatListener);
  }

  currentRoomId = null;

  const mainScreen = document.getElementById("screen-main");
  const roomScreen = document.getElementById("screen-room");
  if (roomScreen) {
    roomScreen.classList.add("hidden");
    roomScreen.classList.remove("active");
  }
  if (mainScreen) {
    mainScreen.classList.remove("hidden");
    mainScreen.classList.add("active");
  }
};

// 4. Pantau & Render 8 Kursi Mic (seat-grid)
function listenToRoomSeats(roomId) {
  const seatsRef = firebase.database().ref(`rooms/${roomId}/seats`);
  roomSeatsListener = seatsRef.on("value", (snapshot) => {
    const seatsData = snapshot.val() || {};
    renderMicSeats(seatsData);
  });
}

function renderMicSeats(seatsData) {
  const grid = document.getElementById("seat-grid");
  if (!grid) return;
  grid.innerHTML = "";

  const currentUser = firebase.auth().currentUser;

  for (let i = 0; i < 8; i++) {
    const occupant = seatsData[i];
    const seatEl = document.createElement("div");
    seatEl.className = "mic-seat" + (occupant ? " occupied" : "");

    if (occupant) {
      seatEl.innerHTML = `
        <div class="seat-avatar" style="position:relative;">
          <span>${occupant.name ? occupant.name.charAt(0).toUpperCase() : "U"}</span>
          ${occupant.muted ? '<small style="position:absolute;bottom:-4px;right:-4px;">🔇</small>' : ''}
        </div>
        <div class="seat-name">${occupant.name || "User"}</div>
      `;
      seatEl.onclick = () => {
        if (currentUser && occupant.uid === currentUser.uid) {
          if (confirm("Turun dari kursi mic?")) leaveMicSeat();
        } else if (typeof openGiftDrawer === "function") {
          openGiftDrawer();
        }
      };
    } else {
      seatEl.innerHTML = `
        <div class="seat-avatar empty"><span>+</span></div>
        <div class="seat-name">No. ${i + 1}</div>
      `;
      seatEl.onclick = () => takeMicSeat(i);
    }

    grid.appendChild(seatEl);
  }
}

// 5. Naik ke Kursi Mic (Jadi Pembicara)
async function takeMicSeat(seatIndex) {
  const user = firebase.auth().currentUser;
  if (!user || !currentRoomId) return;

  if (currentSeatIndex !== -1) {
    await leaveMicSeat();
  }

  try {
    if (rtcClient) {
      await rtcClient.setClientRole("host");
      localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack({
        encoderConfig: "speech_low_latency"
      });
      await rtcClient.publish([localAudioTrack]);
    }

    const userSnap = await firebase.database().ref(`users/${user.uid}`).once("value");
    const profile = userSnap.val() || {};
    const displayName = profile.username || user.email.split("@")[0];

    await firebase.database().ref(`rooms/${currentRoomId}/seats/${seatIndex}`).set({
      uid: user.uid,
      name: displayName,
      muted: false,
      joinedAt: Date.now()
    });

    currentSeatIndex = seatIndex;
    isMicMuted = false;
    updateRoomMicButton(true, false);
  } catch (err) {
    alert("Gagal mengaktifkan mikrofon. Pastikan izin mic di browser diizinkan: " + err.message);
  }
}

// 6. Turun dari Kursi Mic (Kembali Jadi Pendengar)
async function leaveMicSeat() {
  const user = firebase.auth().currentUser;
  if (!user || !currentRoomId || currentSeatIndex === -1) return;

  if (localAudioTrack) {
    localAudioTrack.stop();
    localAudioTrack.close();
    localAudioTrack = null;
  }

  if (rtcClient) {
    try {
      await rtcClient.unpublish();
      await rtcClient.setClientRole("audience");
    } catch (e) {}
  }

  await firebase.database().ref(`rooms/${currentRoomId}/seats/${currentSeatIndex}`).remove();
  currentSeatIndex = -1;
  isMicMuted = false;
  updateRoomMicButton(false, false);
}

// 7. Tombol Mute / Unmute Mic Bawah (btn-room-mic)
window.toggleRoomMic = async function() {
  if (currentSeatIndex === -1 || !localAudioTrack || !currentRoomId) return;
  isMicMuted = !isMicMuted;
  await localAudioTrack.setEnabled(!isMicMuted);
  await firebase.database().ref(`rooms/${currentRoomId}/seats/${currentSeatIndex}/muted`).set(isMicMuted);
  updateRoomMicButton(true, isMicMuted);
};

function updateRoomMicButton(onSeat, muted) {
  const btn = document.getElementById("btn-room-mic");
  if (!btn) return;
  btn.disabled = !onSeat;
  btn.innerText = !onSeat ? "🎙️" : (muted ? "🔇" : "🎙️");
}

// 8. Chat Teks di dalam Voice Room (room-chat-box & room-chat-form)
document.addEventListener("DOMContentLoaded", () => {
  const chatForm = document.getElementById("room-chat-form");
  if (chatForm) {
    chatForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("room-chat-input");
      const user = firebase.auth().currentUser;
      if (!input || !input.value.trim() || !user || !currentRoomId) return;

      const text = input.value.trim();
      input.value = "";

      const userSnap = await firebase.database().ref(`users/${user.uid}`).once("value");
      const profile = userSnap.val() || {};
      const senderName = profile.username || user.email.split("@")[0];

      await firebase.database().ref(`rooms/${currentRoomId}/messages`).push({
        sender: senderName,
        text: text,
        timestamp: Date.now()
      });
    });
  }
});

function listenToRoomChat(roomId) {
  const chatBox = document.getElementById("room-chat-box");
  const chatRef = firebase.database().ref(`rooms/${roomId}/messages`).limitToLast(40);
  roomChatListener = chatRef.on("value", (snapshot) => {
    if (!chatBox) return;
    chatBox.innerHTML = "";
    snapshot.forEach((child) => {
      const msg = child.val();
      const div = document.createElement("div");
      div.className = "chat-msg" + (msg.isGift ? " gift-msg" : "");
      div.style.cssText = msg.isGift
        ? "background:rgba(245,158,11,0.2);border:1px solid #f59e0b;padding:6px 10px;border-radius:8px;margin-bottom:6px;color:#fde68a;"
        : "margin-bottom:6px;font-size:13px;";
      div.innerHTML = `<b>${msg.sender}:</b> <span>${msg.text}</span>`;
      chatBox.appendChild(div);
    });
    chatBox.scrollTop = chatBox.scrollHeight;
  });
}

async function sendSystemRoomChat(roomId, actionText) {
  const user = firebase.auth().currentUser;
  if (!user) return;
  const senderName = user.email.split("@")[0];
  await firebase.database().ref(`rooms/${roomId}/messages`).push({
    sender: "Sistem",
    text: `${senderName} ${actionText}`,
    timestamp: Date.now()
  });
}

// 9. Kontrol Drawer & Iframe Mini-Game
window.openGameDrawer = function() {
  if (typeof closeAllSheets === "function") closeAllSheets();
  const drawer = document.getElementById("game-drawer");
  if (drawer) drawer.classList.remove("hidden");
};

window.launchMiniGame = function(title, url) {
  if (typeof closeAllSheets === "function") closeAllSheets();
  const box = document.getElementById("game-iframe-box");
  const titleEl = document.getElementById("iframe-game-title");
  const iframe = document.getElementById("mini-game-frame");

  if (titleEl) titleEl.innerText = title;
  if (iframe) iframe.src = url;
  if (box) box.classList.remove("hidden");
};

window.closeMiniGame = function() {
  const box = document.getElementById("game-iframe-box");
  const iframe = document.getElementById("mini-game-frame");
  if (box) box.classList.add("hidden");
  if (iframe) iframe.src = "about:blank";
};

// 10. Pengaman Otomatis: Putus Koneksi Saat Tab Browser Ditutup
window.addEventListener("beforeunload", () => {
  if (currentRoomId && currentSeatIndex !== -1) {
    firebase.database().ref(`rooms/${currentRoomId}/seats/${currentSeatIndex}`).remove();
  }
  if (rtcClient) {
    rtcClient.leave();
  }
});
