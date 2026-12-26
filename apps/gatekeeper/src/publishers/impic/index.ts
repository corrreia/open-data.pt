import type { PublisherDefinition } from "#/catalog/define";
import { FEED as baseContractModifications2026 } from "./feeds/base-contract-modifications-2026";
import { FEED as baseContracts2015 } from "./feeds/base-contracts-2015";
import { FEED as baseContracts2016 } from "./feeds/base-contracts-2016";
import { FEED as baseContracts2017 } from "./feeds/base-contracts-2017";
import { FEED as baseContracts2018 } from "./feeds/base-contracts-2018";
import { FEED as baseContracts2019 } from "./feeds/base-contracts-2019";
import { FEED as baseContracts2020 } from "./feeds/base-contracts-2020";
import { FEED as baseContracts2021 } from "./feeds/base-contracts-2021";
import { FEED as baseContracts2022 } from "./feeds/base-contracts-2022";
import { FEED as baseContracts2023 } from "./feeds/base-contracts-2023";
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
  feeds: [
    baseContracts2026,
    baseContracts2025,
    baseContracts2024,
    baseContracts2023,
    baseContracts2022,
    baseContracts2021,
    baseContracts2020,
    baseContracts2019,
    baseContracts2018,
    baseContracts2017,
    baseContracts2016,
    baseContracts2015,
    baseContractModifications2026,
    baseProcurementEntities,
    baseProcurementNotices2026,
  ],
};
