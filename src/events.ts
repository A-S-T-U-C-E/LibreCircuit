/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Bus d’événements de simulation (série, GPIO, fautes…) pour hôtes UI.
 */
export type SimEventMap = {
    /** Octets / texte émis par l’USART (MCU → hôte). */
    serial: { boardId: string; chunk: string; byte?: number };
    /** Changement de port GPIO. */
    gpio: {
        boardId: string;
        portName:
            | "A"
            | "B"
            | "C"
            | "D"
            | "E"
            | "F"
            | "G"
            | "H"
            | "J"
            | "K"
            | "L"
            | `GP${number}`;
    };
    /** Faute pédagogique (LED sans R, court-circuit…). */
    fault: { boardId?: string; code: string; message: string };
    /** Runner démarré / arrêté / pausé. */
    lifecycle: { boardId?: string; state: "run" | "stop" | "pause" | "resume" };
    /** Échantillon sonde (plotter). */
    probe: { probeId: string; tMs: number; volts: number; label?: string };
};

export type SimEventName = keyof SimEventMap;

type Handler<K extends SimEventName> = (payload: SimEventMap[K]) => void;

/**
 * Émetteur typé minimal (sans dépendance externe).
 */
export class SimEventBus {
    private readonly handlers = new Map<SimEventName, Set<Handler<SimEventName>>>();

    /**
     * @param event - Nom d’événement.
     * @param handler - Callback.
     * @returns Désabonnement.
     */
    on<K extends SimEventName>(event: K, handler: Handler<K>): () => void {
        let set = this.handlers.get(event);
        if (!set) {
            set = new Set();
            this.handlers.set(event, set);
        }
        set.add(handler as Handler<SimEventName>);
        return () => {
            set.delete(handler as Handler<SimEventName>);
        };
    }

    /** Émet un événement vers tous les abonnés. */
    emit<K extends SimEventName>(event: K, payload: SimEventMap[K]): void {
        const set = this.handlers.get(event);
        if (!set) return;
        for (const handler of [...set]) {
            handler(payload);
        }
    }

    /** Retire tous les abonnés. */
    clear(): void {
        this.handlers.clear();
    }
}
