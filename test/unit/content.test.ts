import { describe, expect, it } from "vitest";
import { changedPart, changedTokens } from "../../src/lib/curriculum/content";

describe("changed part of a correction", () => {
  it("finds a swapped word", () => expect(changedPart("yesterday I go there", "yesterday I went there")).toEqual({ wrong: "go", right: "went" }));
  it("finds a phrase", () => expect(changedPart("the users was dropping off", "the users were dropping off")).toEqual({ wrong: "was", right: "were" }));
  it("shows a neighbour for an insertion", () => expect(changedPart("I go tomorrow", "I will go tomorrow")).toEqual({ wrong: "go", right: "will go" }));
  it("ignores case and punctuation", () => expect(changedPart("Much more users.", "many more users")).toEqual({ wrong: "Much", right: "many" }));
  it("shows the next word for a deletion", () => expect(changedPart("make the steps more shorter", "make the steps shorter")).toEqual({ wrong: "more shorter", right: "shorter" }));
  it("counts changed words", () => expect(changedTokens("we discussed about it", "we discussed it")).toBe(1));
});
