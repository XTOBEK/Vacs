import React, { useMemo, useState, useEffect } from "react";
import {
  NIGERIA_REGIONS,
  NIGERIA_STATES_DATA,
  NigeriaRegion,
  formatNigeriaStateLga,
  getRecommendedHubForState,
  parseNigeriaStateLga,
} from "../../lib/nigeriaLocations";

interface NigeriaLocationSelectorProps {
  value: string;
  onChange: (nextStateLga: string) => void;
  onHubSuggest?: (hubId: string) => void;
  disabled?: boolean;
  label?: string;
  required?: boolean;
  showRegionFilter?: boolean;
  compact?: boolean;
}

export function NigeriaLocationSelector({
  value,
  onChange,
  onHubSuggest,
  disabled = false,
  label = "Region, State & Area (LGA)",
  required = true,
  showRegionFilter = true,
  compact = false,
}: NigeriaLocationSelectorProps) {
  const parsed = useMemo(() => parseNigeriaStateLga(value), [value]);
  const [regionFilter, setRegionFilter] = useState<NigeriaRegion | "ALL">("ALL");

  const availableStates = useMemo(() => {
    const list =
      regionFilter === "ALL"
        ? NIGERIA_STATES_DATA
        : NIGERIA_STATES_DATA.filter((s) => s.region === regionFilter);
    return [...list].sort((a, b) => a.state.localeCompare(b.state));
  }, [regionFilter]);

  const currentStateEntry = useMemo(
    () =>
      NIGERIA_STATES_DATA.find(
        (s) => s.state.toLowerCase() === parsed.state.toLowerCase()
      ) || NIGERIA_STATES_DATA[0],
    [parsed.state]
  );

  const lgaOptions = useMemo(() => {
    const base = [...currentStateEntry.lgas];
    if (parsed.lga && !base.includes(parsed.lga)) {
      base.unshift(parsed.lga);
    }
    if (!base.includes("Other Area (Specify in Address)")) {
      base.push("Other Area (Specify in Address)");
    }
    return base;
  }, [currentStateEntry, parsed.lga]);

  useEffect(() => {
    if (!value) {
      onChange(formatNigeriaStateLga(currentStateEntry.state, currentStateEntry.lgas[0]));
    }
  }, [value, currentStateEntry, onChange]);

  const handleRegionChange = (nextRegion: NigeriaRegion | "ALL") => {
    setRegionFilter(nextRegion);
    if (nextRegion !== "ALL" && currentStateEntry.region !== nextRegion) {
      const firstInRegion = NIGERIA_STATES_DATA.filter((s) => s.region === nextRegion).sort((a, b) =>
        a.state.localeCompare(b.state)
      )[0];
      if (firstInRegion) {
        onChange(formatNigeriaStateLga(firstInRegion.state, firstInRegion.lgas[0]));
        onHubSuggest?.(firstInRegion.defaultHubId);
      }
    }
  };

  const handleStateChange = (nextStateName: string) => {
    const nextEntry =
      NIGERIA_STATES_DATA.find((s) => s.state === nextStateName) || NIGERIA_STATES_DATA[0];
    onChange(formatNigeriaStateLga(nextEntry.state, nextEntry.lgas[0]));
    onHubSuggest?.(getRecommendedHubForState(nextEntry.state));
  };

  const handleLgaChange = (nextLga: string) => {
    onChange(formatNigeriaStateLga(currentStateEntry.state, nextLga));
  };

  const selectCls = compact
    ? "w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs sm:text-sm font-semibold text-[#263044] outline-none focus:border-[#212E61] disabled:opacity-70"
    : "w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] outline-none focus:border-[#212E61] disabled:opacity-70";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-[#667085]">
          {label} {required ? "*" : ""}
        </label>
        <span className="text-[11px] font-semibold text-[#212E61] bg-[#EEF6F6] px-2 py-0.5 rounded-md">
          {currentStateEntry.region} Region · All 36 States + FCT
        </span>
      </div>

      <div
        className={`grid grid-cols-1 ${
          showRegionFilter ? "sm:grid-cols-3" : "sm:grid-cols-2"
        } gap-2.5`}
      >
        {showRegionFilter && (
          <div>
            <select
              aria-label="Nigerian Geopolitical Region"
              disabled={disabled}
              value={regionFilter}
              onChange={(e) => handleRegionChange(e.target.value as NigeriaRegion | "ALL")}
              className={selectCls}
            >
              <option value="ALL">All 6 Regions (36 States + FCT)</option>
              {NIGERIA_REGIONS.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <select
            aria-label="Nigerian State"
            disabled={disabled}
            value={currentStateEntry.state}
            onChange={(e) => handleStateChange(e.target.value)}
            className={selectCls}
          >
            {availableStates.map((st) => (
              <option key={st.state} value={st.state}>
                {st.state}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            aria-label="Local Government Area or City Area"
            disabled={disabled}
            value={parsed.lga}
            onChange={(e) => handleLgaChange(e.target.value)}
            className={selectCls}
          >
            {lgaOptions.map((lga) => (
              <option key={lga} value={lga}>
                {lga}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
