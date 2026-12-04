// Sa and Sha's real brand mark — a circular badge (gold ring, navy script).
// It's one combined composition, not a separate wordmark, so `variant` has
// nothing different to render for "stacked" vs "horizontal"; it's kept only
// so existing call sites don't need to change. `light` swaps to a solid
// cream cutout of the same mark for dark backgrounds (the footer, dark
// section banners) instead of the full-color version, which was designed
// against a light backdrop.

export interface SaAndShaLogoProps {
  className?: string;
  light?: boolean;
  variant?: "horizontal" | "stacked";
  size?: "sm" | "md" | "lg" | string;
}

const SIZE_MAP: Record<string, string> = {
  sm: "h-7 w-auto",
  md: "h-10 w-auto",
  lg: "h-16 w-auto",
};

export function SaAndShaLogo({
  className,
  light = false,
  size = "md",
}: SaAndShaLogoProps) {
  const src = light ? "/assets/sa-and-sha-logo-white.png" : "/assets/sa-and-sha-logo.png";
  const resolvedClassName = className ?? SIZE_MAP[size] ?? SIZE_MAP.md;

  return <img src={src} alt="Sa and Sha" className={resolvedClassName} />;
}

export default SaAndShaLogo;
