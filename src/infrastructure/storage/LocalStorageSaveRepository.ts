import { EMPTY_SAVE, type SaveData, type SaveRepository } from '../../application/ports';

const KEY = 'hoofline-canterlot-save-v1';

/** Adapter: persists the save data in the browser's localStorage. */
export class LocalStorageSaveRepository implements SaveRepository {
  load(): SaveData {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? { ...EMPTY_SAVE, ...(JSON.parse(raw) as Partial<SaveData>) } : { ...EMPTY_SAVE };
    } catch {
      return { ...EMPTY_SAVE }; // storage blocked or corrupted: start fresh
    }
  }

  save(data: SaveData): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ignore: saving is a convenience, never a reason to crash */
    }
  }
}
