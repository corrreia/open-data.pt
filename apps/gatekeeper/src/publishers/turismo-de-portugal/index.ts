import type { PublisherDefinition } from "#/catalog/define";
import { FEED as travelAgencies } from "./feeds/travel-agencies";
import { FEED as touristEntertainmentAgents } from "./feeds/tourist-entertainment-agents";
import { FEED as mountainVillages } from "./feeds/mountain-villages";
import { FEED as schistVillages } from "./feeds/schist-villages";
import { FEED as historicVillages } from "./feeds/historic-villages";
import { FEED as wineVillages } from "./feeds/wine-villages";
import { FEED as marianShrines } from "./feeds/marian-shrines";
import { FEED as bingos } from "./feeds/bingos";
import { FEED as fatimaRoutes } from "./feeds/fatima-routes";
import { FEED as santiagoRoutes } from "./feeds/santiago-routes";
import { FEED as golfCourses } from "./feeds/golf-courses";
import { FEED as casinos } from "./feeds/casinos";
import { FEED as highPerformanceNauticalCentres } from "./feeds/high-performance-nautical-centres";
import { FEED as highPerformanceSurfCentres } from "./feeds/high-performance-surf-centres";
import { FEED as mountainBikeCentres } from "./feeds/mountain-bike-centres";
import { FEED as touristComplexes } from "./feeds/tourist-complexes";
import { FEED as cyclingGreenways } from "./feeds/cycling-greenways";
import { FEED as walkingGreenways } from "./feeds/walking-greenways";
import { FEED as blueFlagEcotourismBoats } from "./feeds/blue-flag-ecotourism-boats";
import { FEED as touristEstablishments } from "./feeds/tourist-establishments";
import { FEED as tourismSchools } from "./feeds/tourism-schools";
import { FEED as localAccommodation } from "./feeds/local-accommodation";
import { FEED as nauticalStations } from "./feeds/nautical-stations";
import { FEED as nauticalStationWelcomeCentres } from "./feeds/nautical-station-welcome-centres";
import { FEED as thermalSpas } from "./feeds/thermal-spas";
import { FEED as euroveloRoutes } from "./feeds/eurovelo-routes";
import { FEED as longDistanceCyclingRoutes } from "./feeds/long-distance-cycling-routes";
import { FEED as longDistanceWalkingRoutes } from "./feeds/long-distance-walking-routes";
import { FEED as jewishHeritage } from "./feeds/jewish-heritage";
import { FEED as islamicHeritage } from "./feeds/islamic-heritage";
import { FEED as marinasPortsDocks } from "./feeds/marinas-ports-docks";
import { FEED as otherCyclingRoutes } from "./feeds/other-cycling-routes";
import { FEED as otherWalkingRoutes } from "./feeds/other-walking-routes";
import { FEED as unescoWorldHeritage } from "./feeds/unesco-world-heritage";
import { FEED as touristComplexPreliminaryEnquiries } from "./feeds/tourist-complex-preliminary-enquiries";
import { FEED as touristEstablishmentPreliminaryEnquiries } from "./feeds/tourist-establishment-preliminary-enquiries";
import { FEED as blueFlagPortsMarinas } from "./feeds/blue-flag-ports-marinas";
import { FEED as surfSpots } from "./feeds/surf-spots";
import { FEED as approvedTouristComplexProjects } from "./feeds/approved-tourist-complex-projects";
import { FEED as approvedTouristEstablishmentProjects } from "./feeds/approved-tourist-establishment-projects";
import { FEED as completedNationalInterestProjects } from "./feeds/completed-national-interest-projects";
import { FEED as activeNationalInterestProjects } from "./feeds/active-national-interest-projects";
import { FEED as worldSurfReserve } from "./feeds/world-surf-reserve";
import { FEED as cruiseTerminals } from "./feeds/cruise-terminals";

export const PUBLISHER: PublisherDefinition = {
  name: "Turismo de Portugal, I.P.",
  url: "https://www.turismodeportugal.pt/",
  sources: [{ host: "geo.turismodeportugal.pt", minIntervalSeconds: 0.2 }],
  logo: "png",
  feeds: [
    travelAgencies,
    touristEntertainmentAgents,
    mountainVillages,
    schistVillages,
    historicVillages,
    wineVillages,
    marianShrines,
    bingos,
    fatimaRoutes,
    santiagoRoutes,
    golfCourses,
    casinos,
    highPerformanceNauticalCentres,
    highPerformanceSurfCentres,
    mountainBikeCentres,
    touristComplexes,
    cyclingGreenways,
    walkingGreenways,
    blueFlagEcotourismBoats,
    touristEstablishments,
    tourismSchools,
    localAccommodation,
    nauticalStations,
    nauticalStationWelcomeCentres,
    thermalSpas,
    euroveloRoutes,
    longDistanceCyclingRoutes,
    longDistanceWalkingRoutes,
    jewishHeritage,
    islamicHeritage,
    marinasPortsDocks,
    otherCyclingRoutes,
    otherWalkingRoutes,
    unescoWorldHeritage,
    touristComplexPreliminaryEnquiries,
    touristEstablishmentPreliminaryEnquiries,
    blueFlagPortsMarinas,
    surfSpots,
    approvedTouristComplexProjects,
    approvedTouristEstablishmentProjects,
    completedNationalInterestProjects,
    activeNationalInterestProjects,
    worldSurfReserve,
    cruiseTerminals,
  ],
};
