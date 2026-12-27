import type { PublisherDefinition } from "#/catalog/define";
import { FEED as publicSubsidies2020 } from "./feeds/public-subsidies-2020";
import { FEED as publicSubsidies2021 } from "./feeds/public-subsidies-2021";
import { FEED as publicSubsidies2022 } from "./feeds/public-subsidies-2022";
import { FEED as publicSubsidies2023 } from "./feeds/public-subsidies-2023";
import { FEED as publicSubsidies2024 } from "./feeds/public-subsidies-2024";
import { FEED as publicSubsidies2025 } from "./feeds/public-subsidies-2025";

export const PUBLISHER: PublisherDefinition = {
  name: "IGF · Inspeção-Geral de Finanças",
  url: "https://www.igf.gov.pt/",
  sources: ["dados.gov.pt"],
  logo: "png",
  feeds: [publicSubsidies2025, publicSubsidies2024, publicSubsidies2023, publicSubsidies2022, publicSubsidies2021, publicSubsidies2020],
};
