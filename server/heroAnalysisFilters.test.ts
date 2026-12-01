import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HeroAnalysisResult from "../client/src/components/HeroAnalysisResult";
import type { HeroAnalysisResult as AnalysisResult } from "../client/src/lib/heroAnalysis";

vi.mock("../client/src/components/UnifiedChart", () => ({ UnifiedChart: () => null }));
vi.mock("../client/src/lib/trpc", () => ({
  trpc: { naver: {
    unifiedInsight: { useMutation: () => ({ isPending: false }) },
    shoppingStatistics: { useMutation: () => ({ isPending: false }) },
  } },
}));

const keyword = "키보드";
const range = { startDate: "2026-11-01", endDate: "2026-12-01", timeUnit: "date" as const };
const points = [{ period: "2026-11-01", ratio: 30 }];

function render(result: AnalysisResult) {
  return load(renderToStaticMarkup(React.createElement(HeroAnalysisResult, { result, keyword })));
}

describe("AI analysis chart filters", () => {
  beforeEach(() => vi.stubGlobal("React", React));
  afterEach(() => vi.unstubAllGlobals());

  it("shows editable search filters initialized to the applied conditions", () => {
    const $ = render({
      kind: "naver",
      range: { ...range, device: "모바일", ages: ["3", "4"] },
      data: { success: true, keywords: [keyword], trend: { [keyword]: points } },
    });
    expect($("summary").text()).toContain("필터 조건 더보기");
    expect($('input[name="startDate"]').val()).toBe(range.startDate);
    expect($('select[name="device"]').val()).toBe("모바일");
    expect($('select[name="age"]').val()).toBe("3,4");
    expect($('select[name="category"]')).toHaveLength(0);
    expect($('form button[type="submit"]').text()).toBe("필터 적용");
  });

  it("offers a category selector and shopping-specific age codes", () => {
    const $ = render({
      kind: "shopping",
      range: { ...range, categoryCode: "50000003", ages: ["20"] },
      data: {
        success: true,
        comparisons: [{ success: true, shopping: { [keyword]: points } }],
        category: { success: true, categoryCode: "50000003", data: points },
        categoryPath: [],
      },
    });
    expect($('select[name="category"]').val()).toBe("50000003");
    expect($('select[name="age"]').val()).toBe("20");
    expect($('select[name="age"] option[value="3,4"]')).toHaveLength(0);
  });
});
