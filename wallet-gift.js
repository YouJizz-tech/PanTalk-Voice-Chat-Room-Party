// =========================================================
// KONFIGURASI HADIAH DAILY CHECK-IN (MUDAH DIEDIT NANTI)
// =========================================================
const DAILY_CHECKIN_REWARDS = [
  { day: 1, label: "Day 1", coins: 5000000 },
  { day: 2, label: "Day 2", coins: 3500000 },
  { day: 3, label: "Day 3", coins: 3500000 },
  { day: 4, label: "Day 4", coins: 6000000 },
  { day: 5, label: "Day 5", coins: 5000000 },
  { day: 6, label: "Day 6", coins: 5000000 },
  { day: 7, label: "Day 7 Bonus", coins: 15000000 }
];

// =========================================================
// KATALOG GIFT (REGULER, LUCKY, EXCLUSIVE)
// =========================================================
const GIFT_CATALOG = [
  { id: "rose", name: "Mawar Emas", price: 50, type: "reguler", icon: "🌹" },
  { id: "coffee", name: "Kopi Arab", price: 100, type: "reguler", icon: "☕" },
  { id: "mic_gold", name: "Mic Emas", price: 500, type: "reguler", icon: "🎤" },
  { id: "lucky_box", name: "Kotak Hoki", price: 1000, type: "lucky", icon: "🎁" },
  { id: "lucky_clover", name: "Clover 10x", price: 5000, type: "lucky", icon: "🍀" },
  { id: "lucky_crown", name: "Mahkota Hoki", price: 10000, type: "lucky", icon: "👑" },
  { id: "sports_car", name: "Supercar", price: 50000, type: "exclusive", icon: "🏎️" },
  { id: "castle", name: "Istana Sultan", price: 200000, type: "exclusive", icon: "🏰" }
];

let selectedGiftCategory = "reguler";
let selectedGiftItem = GIFT_CATALOG[0];

// =========================================================
// 1. TUTUP SEMUA MODAL / DRAWER
// =========================================================
window.closeAllSheets = function() {
  const ids = ["wallet-modal", "gift-drawer", "game-drawer", "daily-checkin-modal"];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
};

// =========================================================
// 2. DOMPET, TOP-UP KOIN & TUKAR BERLIAN
// =========================================================
window.openWalletModal = function() {
  closeAllSheets();
  const modal = document.getElementById("wallet-modal");
  if (modal) modal.classList.remove("hidden");
};

window.buyCoinsPackage = async function(amount, priceLabel) {
  const user = firebase.auth().currentUser;
  if (!user) return alert("Silakan login terlebih dahulu!");

  const konfirmasi = confirm(`Beli ${amount.toLocaleString("id-ID")} Koin seharga ${priceLabel}?`);
  if (!konfirmasi) return;

  const userRef = firebase.database().ref("users/" + user.uid + "/coins");
  await userRef.transaction((curr) => (curr || 0) + amount);
  alert(`Pembelian berhasil! +${amount.toLocaleString("id-ID")} Koin telah ditambahkan ke dompetmu.`);
};

window.exchangeDiamonds = async function() {
  const user = firebase.auth().currentUser;
  if (!user) return;

  const userRef = firebase.database().ref("users/" + user.uid);
  const snap = await userRef.once("value");
  const data = snap.val() || {};
  const diamonds = data.diamonds || 0;

  if (diamonds <= 0) {
    return alert("Saldo Berlian kamu masih 0. Terima gift di dalam Voice Room untuk mengumpulkan Berlian!");
  }

  const konfirmasi = confirm(`Tukar ${diamonds.toLocaleString("id-ID")} Berlian menjadi ${diamonds.toLocaleString("id-ID")} Koin Emas?`);
  if (!konfirmasi) return;

  await userRef.update({
    diamonds: 0,
    coins: (data.coins || 0) + diamonds
  });
  alert(`Berhasil menukar ${diamonds.toLocaleString("id-ID")} Berlian menjadi Koin!`);
};

// =========================================================
// 3. DAILY CHECK-IN 1-7 HARI
// =========================================================
function getTodayDateString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

window.openDailyCheckinModal = async function() {
  closeAllSheets();
  const user = firebase.auth().currentUser;
  if (!user) return;

  const modal = document.getElementById("daily-checkin-modal");
  const grid = document.getElementById("daily-checkin-grid");
  const btn = document.getElementById("btn-claim-checkin");
  if (!modal || !grid) return;

  const snap = await firebase.database().ref("users/" + user.uid).once("value");
  const data = snap.val() || {};
  const claimedCount = data.checkinDay || 0;
  const lastDate = data.lastCheckinDate || "";
  const today = getTodayDateString();
  const alreadyClaimedToday = (lastDate === today);

  const activeCount = (claimedCount >= 7 && !alreadyClaimedToday) ? 0 : claimedCount;

  grid.innerHTML = "";
  DAILY_CHECKIN_REWARDS.forEach((item, idx) => {
    const isClaimed = idx < activeCount;
    const isTodayTarget = (idx === activeCount && !alreadyClaimedToday);

    const card = document.createElement("div");
    card.className = "checkin-card" +
      (isClaimed ? " claimed" : "") +
      (isTodayTarget ? " active-day" : "") +
      (item.day === 7 ? " bonus-day" : "");

    card.innerHTML = `
      <div class="checkin-day">${item.label}</div>
      <div class="checkin-icon">${isClaimed ? "✅" : (item.day === 7 ? "👑" : "🪙")}</div>
      <div class="checkin-amount">+${(item.coins / 1000000).toFixed(1).replace(".0", "")} Jt</div>
    `;
    grid.appendChild(card);
  });

  if (btn) {
    if (alreadyClaimedToday) {
      btn.disabled = true;
      btn.innerText = "Sudah Klaim Hari Ini (Kembali Besok)";
    } else {
      const nextReward = DAILY_CHECKIN_REWARDS[activeCount];
      btn.disabled = false;
      btn.innerText = `Klaim ${nextReward.label} (+${nextReward.coins.toLocaleString("id-ID")} Koin)`;
    }
  }

  modal.classList.remove("hidden");
};

window.closeDailyCheckinModal = function() {
  const modal = document.getElementById("daily-checkin-modal");
  if (modal) modal.classList.add("hidden");
};

window.claimDailyCheckin = async function() {
  const user = firebase.auth().currentUser;
  if (!user) return;

  const userRef = firebase.database().ref("users/" + user.uid);
  const snap = await userRef.once("value");
  const data = snap.val() || {};

  const today = getTodayDateString();
  if (data.lastCheckinDate === today) {
    return alert("Kamu sudah melakukan Daily Check-in hari ini!");
  }

  let currentDay = data.checkinDay || 0;
  if (currentDay >= 7) currentDay = 0;

  const rewardObj = DAILY_CHECKIN_REWARDS[currentDay];
  const newCoins = (data.coins || 0) + rewardObj.coins;

  await userRef.update({
    coins: newCoins,
    checkinDay: currentDay + 1,
    lastCheckinDate: today
  });

  alert(`Selamat! Klaim ${rewardObj.label} berhasil: +${rewardObj.coins.toLocaleString("id-ID")} Koin!`);
  openDailyCheckinModal();
};

// =========================================================
// 4. DRAWER GIFT DI DALAM VOICE ROOM
// =========================================================
window.openGiftDrawer = async function() {
  closeAllSheets();
  const drawer = document.getElementById("gift-drawer");
  if (!drawer) return;

  // Muat daftar penghuni kursi mic sebagai penerima gift
  const select = document.getElementById("gift-recipient");
  if (select && typeof currentRoomId !== "undefined" && currentRoomId) {
    select.innerHTML = "";
    const snap = await firebase.database().ref(`rooms/${currentRoomId}/seats`).once("value");
    const seats = snap.val() || {};
    let hasRecipient = false;
    Object.keys(seats).forEach((k) => {
      const occ = seats[k];
      if (occ && occ.uid) {
        const opt = document.createElement("option");
        opt.value = occ.uid;
        opt.textContent = `Kursi ${Number(k) + 1}: ${occ.name}`;
        select.appendChild(opt);
        hasRecipient = true;
      }
    });
    if (!hasRecipient) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Belum ada pembicara di mic";
      select.appendChild(opt);
    }
  }

  renderGiftGrid();
  drawer.classList.remove("hidden");
};

window.filterGifts = function(category, btnEl) {
  selectedGiftCategory = category;
  document.querySelectorAll(".gift-tabs button").forEach(b => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  renderGiftGrid();
};

function renderGiftGrid() {
  const grid = document.getElementById("gift-grid");
  if (!grid) return;
  grid.innerHTML = "";

  const filtered = GIFT_CATALOG.filter(g => g.type === selectedGiftCategory);
  selectedGiftItem = filtered[0] || null;

  filtered.forEach((gift, idx) => {
    const card = document.createElement("div");
    card.className = "gift-item" + (idx === 0 ? " selected" : "");
    card.style.cssText = "padding:10px;border-radius:10px;background:#1e293b;text-align:center;border:2px solid " + (idx === 0 ? "#f59e0b" : "transparent");
    card.innerHTML = `
      <div style="font-size:26px;">${gift.icon}</div>
      <div style="font-size:12px;font-weight:bold;margin:4px 0;">${gift.name}</div>
      <div style="font-size:11px;color:#fbbf24;">🪙 ${gift.price.toLocaleString("id-ID")}</div>
    `;
    card.onclick = () => {
      selectedGiftItem = gift;
      grid.querySelectorAll(".gift-item").forEach(el => el.style.borderColor = "transparent");
      card.style.borderColor = "#f59e0b";
    };
    grid.appendChild(card);
  });
}

window.sendSelectedGift = async function() {
  const user = firebase.auth().currentUser;
  const select = document.getElementById("gift-recipient");
  if (!user || !selectedGiftItem || !select || !select.value) {
    return alert("Pilih penerima yang sedang duduk di kursi mic terlebih dahulu!");
  }

  const targetUid = select.value;
  const targetLabel = select.options[select.selectedIndex].textContent;

  const senderRef = firebase.database().ref("users/" + user.uid);
  const snap = await senderRef.once("value");
  const senderData = snap.val() || {};
  const currentCoins = senderData.coins || 0;

  if (currentCoins < selectedGiftItem.price) {
    return alert("Koin tidak cukup! Silakan beli koin di Dompet.");
  }

  let newCoins = currentCoins - selectedGiftItem.price;
  let cashbackNote = "";

  if (selectedGiftItem.type === "lucky" && Math.random() < 0.35) {
    const mult = [2, 3, 5, 10][Math.floor(Math.random() * 4)];
    const reward = selectedGiftItem.price * mult;
    newCoins += reward;
    cashbackNote = ` 🎉 LUCKY WIN ${mult}x (+${reward.toLocaleString("id-ID")} Koin)!`;
  }

  await senderRef.update({ coins: newCoins });

  const diamondGain = Math.floor(selectedGiftItem.price * 0.8);
  await firebase.database().ref("users/" + targetUid + "/diamonds")
    .transaction((curr) => (curr || 0) + diamondGain);

  if (typeof currentRoomId !== "undefined" && currentRoomId) {
    const senderName = senderData.username || user.email.split("@")[0];
    await firebase.database().ref(`rooms/${currentRoomId}/messages`).push({
      sender: "🎁 GIFT",
      text: `${senderName} mengirim ${selectedGiftItem.icon} ${selectedGiftItem.name} ke ${targetLabel}!${cashbackNote}`,
      isGift: true,
      timestamp: Date.now()
    });
  }

  closeAllSheets();
};
