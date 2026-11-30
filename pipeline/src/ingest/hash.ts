import { createHash } from "node:crypto";

// Piège n°4 : rien ne garantit que la source incrémente numero_version pour
// une simple coquille — on hash donc le payload lui-même. Les clés sont
// triées récursivement pour que le hash soit stable même si la source
// change l'ordre des clés JSON sans changer le contenu.
function trierClesRecursivement(valeur: unknown): unknown {
  if (Array.isArray(valeur)) return valeur.map(trierClesRecursivement);
  if (valeur !== null && typeof valeur === "object") {
    return Object.fromEntries(
      Object.entries(valeur as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([cle, v]) => [cle, trierClesRecursivement(v)]),
    );
  }
  return valeur;
}

export function hasherPayload(payload: Record<string, unknown>): string {
  const canonique = JSON.stringify(trierClesRecursivement(payload));
  return createHash("sha256").update(canonique).digest("hex");
}
