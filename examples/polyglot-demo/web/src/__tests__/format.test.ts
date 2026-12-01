import { formatName } from "../utils/format";

test("formats", () => {
  expect(formatName(" a ")).toBe("A");
});
