/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2021, Clément Grennerat
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Compilation Arduino (sketch → Intel HEX) via LibrEduc / BDuino compile.
 *
 * Responsabilités :
 * - POST `https://compile.libreduc.cc/api/compile` (simu navigateur, réseau requis)
 * - Renvoyer stdout / stderr / hex
 *
 * Hors scope : arduino-cli local / upload carte — rôle de BDuino desktop.
 * Offline → compiler chez l’hôte puis `EmulatorManager.loadCodeForBoard`.
 */

/** Réponse normalisée (compatible anciens appels Hexi). */
export type CompileResult = {
    stdout: string;
    stderr: string;
    hex: string;
};

export type CompileOptions = {
    /** FQBN arduino-cli (défaut Uno). */
    fqbn?: string;
};

/** Endpoint public LibrEduc (service bduino-compile). */
export const DEFAULT_COMPILE_URL = "https://compile.libreduc.cc/api/compile";

const DEFAULT_FQBN = "arduino:avr:uno";

let compileUrl = DEFAULT_COMPILE_URL;

/** Remplace l’URL de compile (tests / miroir). */
export function setCompileUrl(url: string): void {
    compileUrl = url.trim() || DEFAULT_COMPILE_URL;
}

/** URL de compile courante. */
export function getCompileUrl(): string {
    return compileUrl;
}

/**
 * Compile un sketch Arduino en Intel HEX via LibrEduc (réseau requis).
 * Pour un build local (arduino-cli / BDuino desktop), préférer charger un HEX déjà produit.
 * @param source - Code source `.ino` / C++ Arduino.
 * @param options - FQBN optionnel.
 * @returns Résultat de compilation (hex éventuellement vide en cas d’échec).
 */
export async function compileToHex(
    source: string,
    options: CompileOptions = {},
): Promise<CompileResult> {
    const sketch = source.trim();
    if (!sketch) {
        return { stdout: "", stderr: "Sketch vide.", hex: "" };
    }
    const fqbn = (options.fqbn ?? DEFAULT_FQBN).trim() || DEFAULT_FQBN;
    let resp: Response;
    try {
        resp = await fetch(compileUrl, {
            method: "POST",
            mode: "cors",
            cache: "no-cache",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: sketch, fqbn }),
        });
    } catch (err) {
        return {
            stdout: "",
            stderr: `Réseau : ${err instanceof Error ? err.message : String(err)}`,
            hex: "",
        };
    }
    if (!resp.ok) {
        let detail = "";
        try {
            const errBody = (await resp.json()) as {
                error?: string;
                log?: string;
                detail?: unknown;
            };
            detail = errBody.error || errBody.log || JSON.stringify(errBody.detail ?? "");
        } catch {
            detail = await resp.text().catch(() => "");
        }
        return {
            stdout: "",
            stderr: detail || `Échec HTTP ${resp.status} lors de la compilation.`,
            hex: "",
        };
    }
    const data = (await resp.json()) as {
        success?: boolean;
        hex?: string;
        log?: string;
        error?: string;
        stdout?: string;
        stderr?: string;
    };
    // Compat éventuelle Hexi (stdout/stderr/hex) + format LibrEduc (success/hex/log)
    const hex = (data.hex ?? "").trim();
    const log = data.log ?? data.stdout ?? "";
    if (data.success === false || (!hex && (data.error || data.stderr))) {
        return {
            stdout: log,
            stderr: data.error || data.stderr || log || "Échec de compilation.",
            hex: "",
        };
    }
    return {
        stdout: log,
        stderr: data.stderr ?? "",
        hex,
    };
}
