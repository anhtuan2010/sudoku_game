import type { NotificationPayload } from "@competitive-sudoku/shared";

export function playNotificationTone(notification: NotificationPayload): void {
  if (typeof window === "undefined") {
    return;
  }

  const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) {
    return;
  }

  const context = new AudioContextClass();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;

  oscillator.type = notification.level === "error" ? "sawtooth" : "triangle";
  oscillator.frequency.value =
    notification.level === "success"
      ? 660
      : notification.level === "warning"
        ? 420
        : notification.level === "error"
          ? 260
          : 520;

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

  oscillator.connect(gain);
  gain.connect(context.destination);

  oscillator.start(now);
  oscillator.stop(now + 0.2);
  window.setTimeout(() => {
    void context.close();
  }, 260);
}
