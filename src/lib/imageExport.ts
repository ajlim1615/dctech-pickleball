/**
 * Style properties for html-to-image to copy (pass as `includeStyleProperties`).
 *
 * By default it copies every computed property, and on Safari two groups break
 * the image: `corner-*-shape` squares off rounded corners, and `stroke-*` hides
 * text outlines. SVG strokes still export, because they are attributes rather
 * than styles. Custom properties are already resolved, so they are skipped too.
 *
 * html-to-image keeps the first list it is given until the page reloads, so
 * every export in the app must use this one.
 */
export function exportStyleProperties(): string[] {
  return Array.from(getComputedStyle(document.documentElement)).filter(
    (name) => !/^(--|corner-|stroke)/.test(name)
  );
}
