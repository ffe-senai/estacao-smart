"use client";

import { onNotify, type NotificationLevel, type Smart40Notification } from "@ffe-senai/smart40";
import { useEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";

/**
 * Mostra as notificações do bus (`notify` do @ffe-senai/smart40) como toast e toca o som dos alarmes.
 * Persistentes ficam fixas, sem botão de fechar, até `dismissNotification(id)`.
 */

const MUTE_KEY = "smart40:mute";
let muted = readMuted();
const muteListeners = new Set<() => void>();

function readMuted() {
    try {
        return typeof localStorage !== "undefined" && localStorage.getItem(MUTE_KEY) === "1";
    } catch {
        return false;
    }
}

export function setMuted(value: boolean) {
    muted = value;
    try {
        localStorage.setItem(MUTE_KEY, value ? "1" : "0");
    } catch {
        // sem storage: vale só nesta aba
    }
    muteListeners.forEach((listener) => listener());
}

export function useMuted() {
    return useSyncExternalStore(
        (listener) => {
            muteListeners.add(listener);
            return () => muteListeners.delete(listener);
        },
        () => muted,
        () => false,
    );
}

let audio: AudioContext | null = null;

/** O navegador só libera áudio depois de um gesto do usuário: prepara o contexto no primeiro clique. */
function unlockAudio() {
    try {
        audio ??= new AudioContext();
        if (audio.state === "suspended") void audio.resume();
    } catch {
        audio = null;
    }
}

/** Tons por nível: alarme é sirene curta (três toques alternados); erro, dois toques graves. */
const TONES: Partial<Record<NotificationLevel, [hz: number, at: number, seconds: number][]>> = {
    alarm: [
        [988, 0, 0.18],
        [740, 0.22, 0.18],
        [988, 0.44, 0.18],
        [740, 0.66, 0.18],
    ],
    error: [
        [440, 0, 0.15],
        [330, 0.2, 0.25],
    ],
    warning: [[660, 0, 0.12]],
    info: [[880, 0, 0.08]],
    success: [[1046, 0, 0.08]],
};

function play(level: NotificationLevel) {
    if (muted) return;
    unlockAudio();
    if (!audio || audio.state !== "running") return;
    const start = audio.currentTime;
    for (const [hz, at, seconds] of TONES[level] ?? []) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = level === "alarm" ? "square" : "sine";
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.08, start + at);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + at + seconds);
        osc.connect(gain).connect(audio.destination);
        osc.start(start + at);
        osc.stop(start + at + seconds);
    }
}

const SHOW = {
    info: toast.info,
    success: toast.success,
    warning: toast.warning,
    error: toast.error,
    alarm: toast.error,
} satisfies Record<NotificationLevel, typeof toast.info>;

/** Escuta o bus de notificações. Renderizado uma vez, no layout raiz. */
export function Notifications() {
    useEffect(() => {
        const visible = new Set<string>();
        window.addEventListener("pointerdown", unlockAudio, { once: true });
        window.addEventListener("keydown", unlockAudio, { once: true });

        const show = (n: Smart40Notification) => {
            const isNew = !n.id || !visible.has(n.id);
            const id = SHOW[n.level](n.title, {
                id: n.id,
                description: n.message,
                duration: n.persistent ? Number.POSITIVE_INFINITY : n.level === "alarm" ? 10_000 : 5_000,
                dismissible: !n.persistent,
                className: n.level === "alarm" ? "smart-toast-alarm" : undefined,
                onDismiss: (t) => visible.delete(String(t.id)),
                onAutoClose: (t) => visible.delete(String(t.id)),
            });
            if (n.id) visible.add(n.id);
            else visible.add(String(id));
            // Só toca quando o aviso aparece, não a cada atualização do mesmo id.
            if (isNew && (n.sound ?? (n.level === "alarm" || n.level === "error"))) play(n.level);
        };
        const hide = (id: string) => {
            visible.delete(id);
            toast.dismiss(id);
        };

        const off = onNotify(show, hide);
        return () => {
            off();
            window.removeEventListener("pointerdown", unlockAudio);
            window.removeEventListener("keydown", unlockAudio);
        };
    }, []);
    return null;
}
