import axe from "axe-core";

/**
 * axe violations in the rendered document, one line per rule with the
 * offending elements, so a failing assertion says what to fix.
 *
 * jsdom does no layout, so rules that need rendered geometry cannot run here:
 * colour contrast is checked in the browser at each width instead.
 */
export async function axeViolations(
  root: Element = document.body,
): Promise<string[]> {
  const results = await axe.run(root, {
    rules: { "color-contrast": { enabled: false } },
  });
  return results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} (${violation.nodes
        .map((node) => node.target.join(" "))
        .join(", ")})`,
  );
}
