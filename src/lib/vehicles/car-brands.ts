export type CarBrandId =
  | "hyundai"
  | "honda"
  | "maruti"
  | "tata"
  | "mahindra"
  | "kia"
  | "toyota"
  | "bmw"
  | "mercedes"
  | "audi"
  | "volkswagen"
  | "skoda"
  | "mg"
  | "renault"
  | "ford"
  | "nissan"
  | "jeep"
  | "volvo"
  | "citroen"
  | "byd"
  | "generic";

export interface CarBrandMeta {
  id: CarBrandId;
  displayName: string;
  shortCode: string;
  accentHex: string;
  logoPath: string | null;
  /** True for dark monochrome marks (e.g. Audi, Kia, Toyota, VW) so they invert cleanly on dark surfaces */
  invertOnDark?: boolean;
}

const BRAND_MATCHERS: Array<{
  meta: CarBrandMeta;
  patterns: RegExp[];
}> = [
  {
    meta: {
      id: "hyundai",
      displayName: "Hyundai",
      shortCode: "HY",
      accentHex: "#002C5F",
      logoPath: "/car-logos/hyundai.png",
    },
    patterns: [
      /\bhyundai\b/i,
      /\b(i10|i20|creta|venue|verna|exter|aura|alcazar|tucson|santro|ioniq)\b/i,
    ],
  },
  {
    meta: {
      id: "honda",
      displayName: "Honda",
      shortCode: "HO",
      accentHex: "#CC0000",
      logoPath: "/car-logos/honda.png",
    },
    patterns: [
      /\bhonda\b/i,
      /\b(city|amaze|elevate|jazz|wr-?v|br-?v|civic|accord|brio)\b/i,
    ],
  },
  {
    meta: {
      id: "maruti",
      displayName: "Maruti Suzuki",
      shortCode: "MS",
      accentHex: "#1E40AF",
      logoPath: "/car-logos/maruti.png",
    },
    patterns: [
      /\b(maruti|suzuki)\b/i,
      /\b(swift|baleno|brezza|dzire|fronx|wagon\s?r|alto|ertiga|grand\s?vitara|ignis|ciaz|jimny|celerio|xl6|s-?presso|eeco|invicto)\b/i,
    ],
  },
  {
    meta: {
      id: "tata",
      displayName: "Tata Motors",
      shortCode: "TA",
      accentHex: "#1D4ED8",
      logoPath: "/car-logos/tata.png",
    },
    patterns: [
      /\btata\b/i,
      /\b(nexon|punch|harrier|safari|altroz|tiago|tigor|curvv|hexa|zest)\b/i,
    ],
  },
  {
    meta: {
      id: "mahindra",
      displayName: "Mahindra",
      shortCode: "MH",
      accentHex: "#B91C1C",
      logoPath: "/car-logos/mahindra.png",
    },
    patterns: [
      /\bmahindra\b/i,
      /\b(xuv\s?\d+|xuv\s?3xo|scorpio|thar|bolero|marazzo|kuv|tuv|be\s?6|xev)\b/i,
    ],
  },
  {
    meta: {
      id: "kia",
      displayName: "Kia",
      shortCode: "KIA",
      accentHex: "#18181B",
      logoPath: "/car-logos/kia.png",
      invertOnDark: true,
    },
    patterns: [/\bkia\b/i, /\b(seltos|sonet|carens|carnival|syros|ev6)\b/i],
  },
  {
    meta: {
      id: "toyota",
      displayName: "Toyota",
      shortCode: "TY",
      accentHex: "#DC2626",
      logoPath: "/car-logos/toyota.png",
      invertOnDark: true,
    },
    patterns: [
      /\btoyota\b/i,
      /\b(innova|fortuner|glanza|hyryder|rumion|camry|hilux|etios|yaris|taisor|vellfire)\b/i,
    ],
  },
  {
    meta: {
      id: "bmw",
      displayName: "BMW",
      shortCode: "BMW",
      accentHex: "#1D6FB8",
      logoPath: "/car-logos/bmw.png",
    },
    patterns: [/\bbmw\b/i, /\b(x1|x3|x5|x7|m340i|3\s?series|5\s?series|2\s?series)\b/i],
  },
  {
    meta: {
      id: "mercedes",
      displayName: "Mercedes-Benz",
      shortCode: "MB",
      accentHex: "#27272A",
      logoPath: "/car-logos/mercedes.png",
    },
    patterns: [
      /\b(mercedes|benz|merc)\b/i,
      /\b(a-?class|c-?class|e-?class|s-?class|gla|glc|gle|gls|amg|eqs)\b/i,
    ],
  },
  {
    meta: {
      id: "audi",
      displayName: "Audi",
      shortCode: "AU",
      accentHex: "#27272A",
      logoPath: "/car-logos/audi.png",
      invertOnDark: true,
    },
    patterns: [/\baudi\b/i, /\b(a4|a6|a8|q3|q5|q7|q8|e-?tron)\b/i],
  },
  {
    meta: {
      id: "volkswagen",
      displayName: "Volkswagen",
      shortCode: "VW",
      accentHex: "#001E50",
      logoPath: "/car-logos/volkswagen.png",
      invertOnDark: true,
    },
    patterns: [/\b(volkswagen|vw)\b/i, /\b(virtus|taigun|polo|vento|tiguan|ameo)\b/i],
  },
  {
    meta: {
      id: "skoda",
      displayName: "Skoda",
      shortCode: "SK",
      accentHex: "#15803D",
      logoPath: "/car-logos/skoda.png",
      invertOnDark: true,
    },
    patterns: [/\b(skoda|škoda)\b/i, /\b(kushaq|slavia|kodiaq|octavia|superb|rapid|kylaq)\b/i],
  },
  {
    meta: {
      id: "mg",
      displayName: "MG Motor",
      shortCode: "MG",
      accentHex: "#B91C1C",
      logoPath: "/car-logos/mg.png",
    },
    patterns: [/\b(mg|morris\s?garages)\b/i, /\b(hector|astor|comet|zs\s?ev|gloster|windsor)\b/i],
  },
  {
    meta: {
      id: "renault",
      displayName: "Renault",
      shortCode: "RN",
      accentHex: "#3F3F46",
      logoPath: "/car-logos/renault.png",
      invertOnDark: true,
    },
    patterns: [/\brenault\b/i, /\b(kiger|triber|kwid|duster|captur)\b/i],
  },
  {
    meta: {
      id: "ford",
      displayName: "Ford",
      shortCode: "FD",
      accentHex: "#003478",
      logoPath: "/car-logos/ford.png",
    },
    patterns: [/\bford\b/i, /\b(ecosport|endeavour|figo|aspire|freestyle)\b/i],
  },
  {
    meta: {
      id: "nissan",
      displayName: "Nissan",
      shortCode: "NS",
      accentHex: "#C3002F",
      logoPath: "/car-logos/nissan.png",
      invertOnDark: true,
    },
    patterns: [/\bnissan\b/i, /\b(magnite|kicks|terrano|micra|sunny|x-?trail)\b/i],
  },
  {
    meta: {
      id: "jeep",
      displayName: "Jeep",
      shortCode: "JP",
      accentHex: "#27272A",
      logoPath: "/car-logos/jeep.png",
    },
    patterns: [/\bjeep\b/i, /\b(compass|meridian|wrangler)\b/i],
  },
  {
    meta: {
      id: "volvo",
      displayName: "Volvo",
      shortCode: "VL",
      accentHex: "#1E3A5F",
      logoPath: "/car-logos/volvo.png",
      invertOnDark: true,
    },
    patterns: [/\bvolvo\b/i, /\b(xc40|xc60|xc90|s90|c40)\b/i],
  },
  {
    meta: {
      id: "citroen",
      displayName: "Citroen",
      shortCode: "CT",
      accentHex: "#991B1B",
      logoPath: "/car-logos/citroen.png",
      invertOnDark: true,
    },
    patterns: [/\b(citroen|citroën)\b/i, /\b(c3|basalt|aircross|ec3)\b/i],
  },
  {
    meta: {
      id: "byd",
      displayName: "BYD",
      shortCode: "BYD",
      accentHex: "#B91C1C",
      logoPath: "/car-logos/byd.png",
    },
    patterns: [/\bbyd\b/i, /\b(atto\s?3|seal|emax)\b/i],
  },
];

const GENERIC_BRAND: CarBrandMeta = {
  id: "generic",
  displayName: "Vehicle",
  shortCode: "CAR",
  accentHex: "#57534E",
  logoPath: null,
};

/**
 * Resolves the manufacturer brand and official local transparent high-res logo asset path
 * from a vehicle model string (e.g. "Hyundai i20 Asta 2021" -> /car-logos/hyundai.png).
 */
export function detectCarBrand(carName?: string | null): CarBrandMeta {
  if (!carName || typeof carName !== "string") {
    return GENERIC_BRAND;
  }
  const normalized = carName.trim();
  if (!normalized) {
    return GENERIC_BRAND;
  }

  for (const entry of BRAND_MATCHERS) {
    if (entry.patterns.some((pattern) => pattern.test(normalized))) {
      return entry.meta;
    }
  }

  return GENERIC_BRAND;
}
