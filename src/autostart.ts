import { isTauri } from "./platform";

/** Estado real del autoarranque, o null si no estamos en Tauri. */
export async function readAutostartEnabled(): Promise<boolean | null> {
  if (!isTauri()) return null;

  try {
    const { isEnabled } = await import("@tauri-apps/plugin-autostart");
    return await isEnabled();
  } catch {
    return null;
  }
}

export async function setAutostartEnabled(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return true;

  try {
    const { disable, enable } = await import("@tauri-apps/plugin-autostart");
    if (enabled) {
      await enable();
    } else {
      await disable();
    }
    return true;
  } catch {
    return false;
  }
}
