/** "part-a" or "integrated" as a readable name: spaces for dashes, first letter capital. */
export function componentName(component: string): string {
  const words = component.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
