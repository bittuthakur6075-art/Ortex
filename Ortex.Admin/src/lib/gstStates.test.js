import { describe, expect, it } from "vitest"
import { selectableStates, stateLabel, stateName, stateNameToCode } from "./gstStates"

describe("GST states", () => {
  it("names and codes convert both ways, old names included", () => {
    expect(stateName("7")).toBe("Delhi")
    expect(stateLabel("07")).toBe("Delhi (07)")
    expect(stateNameToCode(" maharashtra ")).toBe("27")
    expect(stateNameToCode("Orissa")).toBe("21")
    expect(stateNameToCode("New Delhi")).toBe("07")
    expect(stateNameToCode("Atlantis")).toBe("")
  })

  it("a retired code still reads on an old record but is not offered for a new one", () => {
    expect(stateName("28")).toBe("Andhra Pradesh (old)")
    expect(selectableStates("").map(([c]) => c)).not.toContain("28")
    expect(selectableStates("28").map(([c]) => c)).toContain("28")
    expect(selectableStates("28").map(([c]) => c)).not.toContain("25")
  })
})
