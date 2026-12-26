import type { PublisherDefinition } from "#/catalog/define";
import { FEED as baseContractModifications2026 } from "./feeds/base-contract-modifications-2026";
import { FEED as baseContracts2024 } from "./feeds/base-contracts-2024";
import { FEED as baseContracts2025 } from "./feeds/base-contracts-2025";
import { FEED as baseContracts2026 } from "./feeds/base-contracts-2026";
import { FEED as baseProcurementEntities } from "./feeds/base-procurement-entities";
import { FEED as baseProcurementNotices2026 } from "./feeds/base-procurement-notices-2026";

export const PUBLISHER: PublisherDefinition = {
  name: "IMPIC · Instituto dos Mercados Públicos, do Imobiliário e da Construção",
  url: "https://www.impic.pt/",
  sources: ["dados.gov.pt"],
  logo: "png",
  feeds: [baseContracts2026, baseContracts2025, baseContracts2024, baseContractModifications2026, baseProcurementEntities, baseProcurementNotices2026],
};
