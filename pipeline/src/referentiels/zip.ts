// Extraction d'un fichier d'une archive ZIP en mémoire (méthodes « stockée » et
// « deflate », les seules utilisées par les exports open data). Node sait
// décompresser le deflate mais pas lire le répertoire d'une archive ZIP.
import { inflateRawSync } from "node:zlib";

export function extraireDuZip(archive: Buffer, nom: string): Buffer {
  // Fin du répertoire central : signature 0x06054b50, cherchée depuis la fin.
  let fin = -1;
  for (let i = archive.length - 22; i >= Math.max(0, archive.length - 65_557); i--) {
    if (archive.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error("Archive ZIP illisible (fin du répertoire introuvable)");
  const nbEntrees = archive.readUInt16LE(fin + 10);
  let pos = archive.readUInt32LE(fin + 16);
  for (let n = 0; n < nbEntrees; n++) {
    if (archive.readUInt32LE(pos) !== 0x02014b50) throw new Error("Archive ZIP illisible (répertoire central)");
    const methode = archive.readUInt16LE(pos + 10);
    const tailleCompressee = archive.readUInt32LE(pos + 20);
    const longueurNom = archive.readUInt16LE(pos + 28);
    const longueurExtra = archive.readUInt16LE(pos + 30);
    const longueurCommentaire = archive.readUInt16LE(pos + 32);
    const enTeteLocal = archive.readUInt32LE(pos + 42);
    const nomEntree = archive.toString("utf8", pos + 46, pos + 46 + longueurNom);
    if (nomEntree === nom) {
      // En-tête local : ses longueurs de nom et d'extra peuvent différer du répertoire central.
      const debut = enTeteLocal + 30 + archive.readUInt16LE(enTeteLocal + 26) + archive.readUInt16LE(enTeteLocal + 28);
      const donnees = archive.subarray(debut, debut + tailleCompressee);
      if (methode === 0) return Buffer.from(donnees);
      if (methode === 8) return inflateRawSync(donnees);
      throw new Error(`Méthode de compression ZIP non gérée : ${methode}`);
    }
    pos += 46 + longueurNom + longueurExtra + longueurCommentaire;
  }
  throw new Error(`« ${nom} » absent de l'archive`);
}
