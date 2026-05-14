import { describe, expect, it } from "vitest";
import { isAdminListResponse, unwrapAdminList } from "./adminList";

describe("unwrapAdminList", () => {
  it("returns array as-is", () => {
    const a = [{ id: 1 }];
    expect(unwrapAdminList(a)).toBe(a);
  });

  it("unwraps paged envelope", () => {
    const inner = [{ id: 2 }];
    expect(
      unwrapAdminList({
        results: inner,
        count: 1,
        page: 1,
        limit: 25,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      }),
    ).toEqual(inner);
  });

  it("detects paged envelope", () => {
    expect(isAdminListResponse({ results: [], count: 0 })).toBe(true);
    expect(isAdminListResponse([])).toBe(false);
  });
});
