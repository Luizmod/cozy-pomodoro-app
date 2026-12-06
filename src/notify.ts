import { isTauri } from "./platform";
import type { Phase } from "./timer";

const MESSAGES: Record<Phase, { title: string; body: string }> = {
  focus: {
    title: "Enfoque completado",
    body: "Buen trabajo. Tómate un respiro.",
  },
  shortBreak: {
    title: "Descanso terminado",
    body: "Volvamos con calma.",
  },
  longBreak: {
    title: "Descanso largo terminado",
    body: "Un nuevo ciclo empieza.",
  },
};

export async function notifyPhase(finished: Phase): Promise<void> {
  const { title, body } = MESSAGES[finished];

  if (isTauri()) {
    try {
      const { isPermissionGranted, requestPermission, sendNotification } =
        await import("@tauri-apps/plugin-notification");

      let granted = await isPermissionGranted();
      if (!granted) {
        granted = (await requestPermission()) === "granted";
      }
      if (granted) {
        sendNotification({ title, body });
      }
    } catch {
      // Si Windows bloquea el aviso, el sonido sigue avisando.
    }
    return;
  }

  if (typeof Notification === "undefined") return;

  try {
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }
    if (Notification.permission !== "granted") return;
    new Notification(title, { body, silent: true });
  } catch {
    // Navegador sin notificaciones: no interrumpir el temporizador.
  }
}
