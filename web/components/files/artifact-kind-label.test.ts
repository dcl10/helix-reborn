import { describe, expect, it } from "vitest";

import {
  ARTIFACT_KIND_GROUPS,
  ARTIFACT_KIND_LABELS,
  artifactKindGroup,
} from "@/components/files/artifact-kind-label";
import { ARTIFACT_KINDS } from "@/lib/eda";

describe("ARTIFACT_KIND_LABELS", () => {
  it("has a label for every artifact kind", () => {
    for (const kind of ARTIFACT_KINDS) {
      expect(ARTIFACT_KIND_LABELS[kind]).toBeTruthy();
    }
  });
});

describe("artifactKindGroup", () => {
  it("places every artifact kind in exactly one group", () => {
    for (const kind of ARTIFACT_KINDS) {
      const matches = ARTIFACT_KIND_GROUPS.filter((group) =>
        group.kinds.includes(kind),
      );
      expect(matches).toHaveLength(1);
      expect(artifactKindGroup(kind)).toBe(matches[0].label);
    }
  });
});
