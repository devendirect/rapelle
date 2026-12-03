import { describe, expect, it } from "vitest";
import { analyserSalubrite, communeDeLAgrement } from "../../src/parsing/salubrite.ts";

describe("analyserSalubrite", () => {
  it("lit les écritures courantes d'un numéro français", () => {
    expect(analyserSalubrite("FR 29.019.001 CE")).toEqual(["29019001"]);
    expect(analyserSalubrite("fr 15.196.001 ce")).toEqual(["15196001"]);
    expect(analyserSalubrite("fr 91 432 001")).toEqual(["91432001"]);
    expect(analyserSalubrite("FR29019001CE")).toEqual(["29019001"]);
    expect(analyserSalubrite("29-019-001")).toEqual(["29019001"]);
    expect(analyserSalubrite("29.019.001")).toEqual(["29019001"]);
  });

  it("gère la Corse et l'outre-mer", () => {
    expect(analyserSalubrite("FR 2A.004.001 CE")).toEqual(["2A004001"]);
    expect(analyserSalubrite("FR 974.11.001 CE")).toEqual(["97411001"]);
  });

  it("garde plusieurs numéros, sans doublon", () => {
    expect(analyserSalubrite("FR 29.019.001 CE / FR 56.162.002 CE / fr 29.019.001")).toEqual(["29019001", "56162002"]);
  });

  it("écarte les numéros étrangers et les mentions vides", () => {
    expect(analyserSalubrite("IT 12 345 CE")).toEqual([]);
    expect(analyserSalubrite("ES 10.01234/M CE")).toEqual([]);
    expect(analyserSalubrite("aucune")).toEqual([]);
    expect(analyserSalubrite("oui")).toEqual([]);
    expect(analyserSalubrite(null)).toEqual([]);
  });

  it("écarte un département qui n'existe pas", () => {
    expect(analyserSalubrite("FR 99.123.001 CE")).toEqual([]);
  });

  it("donne le code commune Insee", () => {
    expect(communeDeLAgrement("91432001")).toBe("91432");
    expect(communeDeLAgrement("97411001")).toBe("97411");
  });
});
