/**
 * The app icon: a white tooth on a square with a gentle fade.
 * The phone rounds the corners itself, so the square fills the whole picture.
 * "Maskable" icons get a smaller tooth: Android may crop the edges into a circle.
 */

/** A tooth outline, drawn on a 100 x 100 grid. */
const TOOTH =
  "M30 18 C19 18 13 28 15 41 C17 52 21 58 23 70 C25 82 27 89 33 89 C39 89 40 80 42 72 " +
  "C44 64 46 59 50 59 C54 59 56 64 58 72 C60 80 61 89 67 89 C73 89 75 82 77 70 " +
  "C79 58 83 52 85 41 C87 28 81 18 70 18 C62 18 58 23 50 23 C42 23 38 18 30 18 Z";

export function AppIcon({
  size,
  maskable,
  background,
  foreground,
}: {
  size: number;
  maskable: boolean;
  /** The fade behind the tooth, top to bottom. */
  background: { from: string; to: string };
  foreground: string;
}) {
  // Share of the picture the tooth takes up. Maskable icons keep the middle 80% safe.
  const toothShare = maskable ? 0.5 : 0.66;
  const tooth = Math.round(size * toothShare);
  return (
    <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", backgroundImage: `linear-gradient(180deg, ${background.from}, ${background.to})` }}>
      <svg width={tooth} height={tooth} viewBox="0 0 100 100">
        <path d={TOOTH} fill={foreground} />
      </svg>
    </div>
  );
}
