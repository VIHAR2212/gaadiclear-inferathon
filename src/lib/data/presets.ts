import demoCasesData from "../../../data/demo-cases.json";
import { DemoCasePreset } from "@/types/deal";

export const ALL_PRESETS: readonly DemoCasePreset[] = demoCasesData as DemoCasePreset[];

const PRESET_BY_ID = new Map<string, DemoCasePreset>();
const PRESET_BY_DEAL_ID = new Map<string, DemoCasePreset>();

for (const preset of ALL_PRESETS) {
  PRESET_BY_ID.set(preset.id, preset);
  if (!PRESET_BY_DEAL_ID.has(preset.expectedResult.deal_id)) {
    PRESET_BY_DEAL_ID.set(preset.expectedResult.deal_id, preset);
  }
}

export function getPresetById(caseId?: string): DemoCasePreset | undefined {
  if (!caseId) return undefined;
  return PRESET_BY_ID.get(caseId.trim());
}

export function getPresetByDealId(dealId?: string): DemoCasePreset | undefined {
  if (!dealId) return undefined;
  return PRESET_BY_DEAL_ID.get(dealId.trim());
}

export function getPresetOrDefault(caseId?: string): DemoCasePreset {
  return getPresetById(caseId) ?? ALL_PRESETS[0];
}
