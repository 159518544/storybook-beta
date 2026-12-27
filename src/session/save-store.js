// 保存層: ゲームロジックから分離したストレージアダプタ。
// 現在は localStorage 実装のみ。将来クラウドセーブへ移行する場合は
// 同じインターフェース（read/write/backup/clear）の別実装に差し替える。
// 個人情報の収集は行わない。保存するのはゲーム進行データのみ。
export const SAVE_STORE_KEYS = {
  checkpoint: 'storybook-phase03-checkpoint',
  backup: 'storybook-beta-save-backup',
};

export function createSaveStore(storage, keys = SAVE_STORE_KEYS) {
  if (!storage || typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function')
    throw new Error('save store requires a storage with getItem/setItem');
  return {
    keys,
    readCheckpointRaw() { return storage.getItem(keys.checkpoint); },
    writeCheckpointRaw(raw) { storage.setItem(keys.checkpoint, raw); },
    // 読み込み（インポート）前に現在データを退避する。失敗しても本処理は止めない。
    backupCurrent() {
      const current = storage.getItem(keys.checkpoint);
      if (current === null) return false;
      storage.setItem(keys.backup, JSON.stringify({
        backedUpAt: new Date().toISOString(), checkpoint: current,
      }));
      return true;
    },
    readBackup() {
      const raw = storage.getItem(keys.backup);
      if (raw === null) return null;
      try {
        const data = JSON.parse(raw);
        if (typeof data?.checkpoint !== 'string') return null;
        return data;
      } catch { return null; }
    },
    clear() {
      storage.removeItem?.(keys.checkpoint);
    },
  };
}

// テストプレイヤー向け診断情報（任意出力用）。個人情報は含めない。
export function buildTestReport(info = {}) {
  return {
    game: '境界列車と幻想の絵本',
    version: info.version ?? null,
    exportedAt: new Date().toISOString(),
    leaderId: info.leaderId ?? null,
    deck: info.deck ?? null,
    runSeed: info.runSeed ?? null,
    screen: info.screen ?? null,
    battle: info.battle ?? null,
    lastResult: info.lastResult ?? null,
    playSeconds: info.playSeconds ?? null,
    rewards: info.rewards ?? null,
    errors: info.errors ?? [],
    savedAt: info.savedAt ?? null,
  };
}
