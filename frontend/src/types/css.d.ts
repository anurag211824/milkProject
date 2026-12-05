import "react";

declare module "react" {
  // Allows CSS custom properties (--name) in style objects without casts.
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}
