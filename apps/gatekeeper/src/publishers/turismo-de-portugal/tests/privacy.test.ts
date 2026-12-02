import { describe, expect, it } from "vitest";
import { PUBLISHER } from "#/publishers/turismo-de-portugal/index";

const PRIVATE_CONTACT_OR_OPERATOR_FIELDS = new Set([
  "Email",
  "E_mail",
  "Endereco_ent_gest",
  "SedeSocial",
  "Arquiteto",
  "EntProprietaria",
  "EntExploradora",
  "EntExplora",
  "EntAdministradora",
  "EntGestora",
  "EntidadeExploradora",
  "EntidadeGestora",
]);

describe("Turismo de Portugal catalogue selection", () => {
  it("publishes every useful SIGTUR layer except the Blue Flag beach list already read from APA", () => {
    expect(PUBLISHER.feeds).toHaveLength(44);
    expect(PUBLISHER.feeds.map((feed) => feed.slug)).not.toContain("turismo-portugal-blue-flag-beaches-feed");
  });

  it("requests an explicit field allowlist with direct contacts and proprietor or operator names left upstream", () => {
    for (const feed of PUBLISHER.feeds) {
      const fields = feed.config.fields?.split(",") ?? [];
      expect(fields.length, feed.slug).toBeGreaterThan(0);
      expect(
        fields.filter((field) => PRIVATE_CONTACT_OR_OPERATOR_FIELDS.has(field)),
        feed.slug,
      ).toEqual([]);
    }
  });
});
