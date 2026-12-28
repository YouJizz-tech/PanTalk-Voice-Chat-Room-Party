// =========================================================
// KONFIGURASI M2V FIREBASE (COMPAT SDK v10.12.2)
// =========================================================
const M2V_CONFIG = {
  DB_ROOT: "M2V",          // Node utama M2V di Realtime Database
  USERS_ROOT: "users",     // Node profil & saldo asli PanTalk
  COIN_FIELD: "coins",     // Nama field koin di users/{uid}
  SAVE_SPIN_HISTORY: true, // Simpan riwayat spin ke M2V/spins/{uid}
  DEBUG: true              // Tampilkan log koneksi di console
};
// =========================================================

(function () {
  if (typeof firebase === "undefined") {
    console.warn("[M2V-Firebase] Firebase SDK belum dimuat.");
    return;
  }

  const m2vAuth = typeof auth !== "undefined" ? auth : firebase.auth();
  const m2vDb = typeof db !== "undefined" ? db : firebase.database();

  let initPromise = null;
  let currentUid = null;
  let currentProfile = null;
  let coinsListenerRef = null;
  let coinsListenerFn = null;
  const activeCleanups = new Set();

  function log(...args) {
    if (M2V_CONFIG.DEBUG) console.log("[M2V-Firebase]", ...args);
  }

  function registerCleanup(fn) {
    activeCleanups.add(fn);
    return () => {
      activeCleanups.delete(fn);
      fn();
    };
  }

  function stopAllWatchers() {
    if (coinsListenerRef && coinsListenerFn) {
      coinsListenerRef.off("value", coinsListenerFn);
      coinsListenerRef = null;
      coinsListenerFn = null;
    }
    Array.from(activeCleanups).forEach((fn) => {
      try {
        fn();
      } catch (e) {}
    });
    activeCleanups.clear();
    initPromise = null;
    currentUid = null;
    currentProfile = null;
  }

  function init() {
    if (m2vAuth.currentUser) {
      currentUid = m2vAuth.currentUser.uid;
      return Promise.resolve(currentUid);
    }

    if (initPromise) return initPromise;

    initPromise = new Promise((resolve, reject) => {
      let unsub;
      unsub = m2vAuth.onAuthStateChanged(
        (user) => {
          if (typeof unsub === "function") unsub();
          if (!user) {
            initPromise = null;
            reject(new Error("Belum login di PanTalk."));
            return;
          }
          currentUid = user.uid;
          log("Terhubung dengan UID PanTalk:", currentUid);
          resolve(currentUid);
        },
        (err) => {
          if (typeof unsub === "function") unsub();
          initPromise = null;
          reject(err);
        }
      );
    });

    return initPromise;
  }

  async function loadPlayer() {
    const uid = await init();
    const userSnap = await m2vDb.ref(`${M2V_CONFIG.USERS_ROOT}/${uid}`).once("value");
    const u = userSnap.val() || {};

    currentProfile = {
      uid,
      pantalkId: u.pantalkId || "100001",
      name: u.nickname || u.username || "User",
      coins: Number(u[M2V_CONFIG.COIN_FIELD] || 0)
    };

    const playerRef = m2vDb.ref(`${M2V_CONFIG.DB_ROOT}/players/${uid}`);
    const pSnap = await playerRef.once("value");
    if (!pSnap.exists()) {
      await playerRef.set({
        name: currentProfile.name,
        pantalkId: currentProfile.pantalkId,
        totalBet: 0,
        totalWin: 0,
        totalSpins: 0,
        biggestWin: 0,
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });
    } else {
      await playerRef.update({
        name: currentProfile.name,
        pantalkId: currentProfile.pantalkId,
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });
    }

    return currentProfile;
  }

  async function adjustCoins(delta) {
    const uid = await init();
    const rawDelta = Number(delta);
    if (!Number.isFinite(rawDelta)) {
      throw new Error("Nominal perubahan koin tidak valid.");
    }
    const numDelta = Math.round(rawDelta);
    const ref = m2vDb.ref(`${M2V_CONFIG.USERS_ROOT}/${uid}/${M2V_CONFIG.COIN_FIELD}`);

    // Hangatkan cache lokal agar transaksi tidak batal saat nilai awal null
    const curSnap = await ref.once("value");
    const initialVal = Number(curSnap.val() || 0);
    if (initialVal + numDelta < 0) {
      throw new Error("Koin tidak mencukupi.");
    }

    const result = await ref.transaction((current) => {
      if (current === null) {
        return initialVal + numDelta >= 0 ? initialVal + numDelta : undefined;
      }
      const next = Number(current) + numDelta;
      if (!Number.isFinite(next) || next < 0) return;
      return next;
    });

    if (!result.committed) {
      throw new Error("Koin tidak mencukupi.");
    }

    const finalCoins = Number(result.snapshot.val() || 0);
    if (currentProfile) currentProfile.coins = finalCoins;
    if (typeof userProfile !== "undefined" && userProfile) {
      userProfile.coins = finalCoins;
    }
    return finalCoins;
  }

  async function debitBet(betAmount) {
    const rawBet = Number(betAmount);
    const numBet = Number.isFinite(rawBet) ? Math.max(0, Math.round(rawBet)) : 0;
    if (numBet === 0) return Number(currentProfile?.coins || 0);
    return adjustCoins(-numBet);
  }

  async function recordSpin({
    bet = 0,
    win = 0,
    alreadyDebited = false,
    multiplier = 1,
    isFreeSpin = false,
    scatterCount = 0
  } = {}) {
    const uid = await init();
    const rawBet = Number(bet);
    const rawWin = Number(win);
    const numBet = Number.isFinite(rawBet) ? Math.max(0, Math.round(rawBet)) : 0;
    const numWin = Number.isFinite(rawWin) ? Math.max(0, Math.round(rawWin)) : 0;
    const numMult = Number.isFinite(Number(multiplier)) ? Number(multiplier) : 1;
    const numScatter = Number.isFinite(Number(scatterCount)) ? Math.max(0, Math.floor(Number(scatterCount))) : 0;
    const delta = alreadyDebited ? numWin : numWin - numBet;

    const finalCoins = delta !== 0
      ? await adjustCoins(delta)
      : Number(currentProfile?.coins || 0);

    await m2vDb.ref(`${M2V_CONFIG.DB_ROOT}/players/${uid}`).update({
      name: currentProfile?.name || "User",
      pantalkId: currentProfile?.pantalkId || "100001",
      totalBet: firebase.database.ServerValue.increment(numBet),
      totalWin: firebase.database.ServerValue.increment(numWin),
      totalSpins: firebase.database.ServerValue.increment(1),
      updatedAt: firebase.database.ServerValue.TIMESTAMP
    });

    if (numWin > 0) {
      await m2vDb
        .ref(`${M2V_CONFIG.DB_ROOT}/players/${uid}/biggestWin`)
        .transaction((cur) => Math.max(Number(cur || 0), numWin));
    }

    if (M2V_CONFIG.SAVE_SPIN_HISTORY) {
      await m2vDb.ref(`${M2V_CONFIG.DB_ROOT}/spins/${uid}`).push({
        bet: numBet,
        win: numWin,
        multiplier: numMult,
        isFreeSpin: Boolean(isFreeSpin),
        scatterCount: numScatter,
        coinsAfter: finalCoins,
        timestamp: firebase.database.ServerValue.TIMESTAMP
      });
    }

    return finalCoins;
  }

  function watchCoins(onChange) {
    let active = true;

    init()
      .then((uid) => {
        if (!active) return;
        if (coinsListenerRef && coinsListenerFn) {
          coinsListenerRef.off("value", coinsListenerFn);
        }
        coinsListenerRef = m2vDb.ref(`${M2V_CONFIG.USERS_ROOT}/${uid}/${M2V_CONFIG.COIN_FIELD}`);
        coinsListenerFn = (snap) => {
          const val = Number(snap.val() || 0);
          if (currentProfile) currentProfile.coins = val;
          if (typeof onChange === "function") onChange(val);
        };
        coinsListenerRef.on("value", coinsListenerFn, (err) => log("Coins watch error:", err));
      })
      .catch((err) => log("Init watchCoins gagal:", err));

    return registerCleanup(() => {
      active = false;
      if (coinsListenerRef && coinsListenerFn) {
        coinsListenerRef.off("value", coinsListenerFn);
        coinsListenerRef = null;
        coinsListenerFn = null;
      }
    });
  }

  function watchLeaderboard(onData, limitCount = 10) {
    let active = true;
    let lbQuery = null;
    let handler = null;
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limitCount) || 10)));

    init()
      .then(() => {
        if (!active) return;
        lbQuery = m2vDb
          .ref(`${M2V_CONFIG.DB_ROOT}/players`)
          .orderByChild("totalWin")
          .limitToLast(safeLimit);

        handler = (snap) => {
          const rows = [];
          snap.forEach((child) => {
            const v = child.val() || {};
            rows.push({
              uid: child.key,
              name: v.name || "User",
              pantalkId: v.pantalkId || "",
              totalWin: Number(v.totalWin || 0),
              biggestWin: Number(v.biggestWin || 0),
              totalSpins: Number(v.totalSpins || 0)
            });
          });
          rows.sort((a, b) => b.totalWin - a.totalWin);
          if (typeof onData === "function") onData(rows);
        };

        lbQuery.on("value", handler, (err) => log("Leaderboard error:", err));
      })
      .catch((err) => log("Init watchLeaderboard gagal:", err));

    return registerCleanup(() => {
      active = false;
      if (lbQuery && handler) {
        lbQuery.off("value", handler);
        lbQuery = null;
        handler = null;
      }
    });
  }

  function watchSettings(onData) {
    let active = true;
    let settingsRef = null;
    let handler = null;

    init()
      .then(() => {
        if (!active) return;
        settingsRef = m2vDb.ref(`${M2V_CONFIG.DB_ROOT}/settings`);
        handler = (snap) => {
          if (typeof onData === "function") onData(snap.val() || {});
        };
        settingsRef.on("value", handler, (err) => log("Settings error:", err));
      })
      .catch((err) => log("Init watchSettings gagal:", err));

    return registerCleanup(() => {
      active = false;
      if (settingsRef && handler) {
        settingsRef.off("value", handler);
        settingsRef = null;
        handler = null;
      }
    });
  }

  window.M2V_DB = {
    init,
    getUid: () => currentUid,
    getProfile: () => currentProfile,
    loadPlayer,
    debitBet,
    adjustCoins,
    recordSpin,
    watchCoins,
    watchLeaderboard,
    watchSettings,
    stopAllWatchers
  };

  window.dispatchEvent(new CustomEvent("m2v:firebase-ready", { detail: window.M2V_DB }));
})();
