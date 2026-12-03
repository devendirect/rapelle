// Lecture de codes-barres dans le navigateur (code exécuté côté client).
// Chrome et Edge sur Android savent lire les codes-barres eux-mêmes
// (BarcodeDetector) ; Safari (iPhone) et Firefox non : on charge alors le
// décodeur ZXing compilé en WebAssembly (environ 1 Mo), servi par le site,
// seulement quand il est nécessaire.

export interface Detecteur {
  detect(source: CanvasImageSource): Promise<{ rawValue: string; format: string }[]>;
}

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

interface BarcodeDetectorNatif {
  new (options: { formats: string[] }): Detecteur;
  getSupportedFormats(): Promise<string[]>;
}

export async function creerDetecteur(): Promise<Detecteur> {
  const natif = (globalThis as { BarcodeDetector?: BarcodeDetectorNatif }).BarcodeDetector;
  if (natif) {
    try {
      const gere = await natif.getSupportedFormats();
      if (gere.includes("ean_13")) return new natif({ formats: FORMATS.filter((f) => gere.includes(f)) });
    } catch {
      // Détecteur natif présent mais inutilisable : on passe au décodeur WebAssembly.
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: urlWasm }] = await Promise.all([
    import("barcode-detector/ponyfill"),
    import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);
  prepareZXingModule({
    overrides: { locateFile: (chemin: string, prefixe: string) => (chemin.endsWith(".wasm") ? urlWasm : prefixe + chemin) },
    fireImmediately: true,
  });
  return new BarcodeDetector({ formats: FORMATS as never[] }) as unknown as Detecteur;
}

/** Clé de contrôle GS1 (EAN-8, UPC-A, EAN-13, GTIN-14) : écarte les lectures erronées. */
export function cleValide(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code) || /^0+$/.test(code)) return false;
  const chiffres = code.split("").map(Number);
  const cle = chiffres.pop()!;
  let somme = 0;
  for (let i = 0; i < chiffres.length; i++) somme += chiffres[chiffres.length - 1 - i]! * (i % 2 === 0 ? 3 : 1);
  return (10 - (somme % 10)) % 10 === cle;
}
