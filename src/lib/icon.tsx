import { ImageResponse } from "next/og";

/** The app icon (a white pawn on a green tile), drawn at any size. */
export function renderIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #10b981, #047857)",
        }}
      >
        <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 100 100">
          <circle cx="50" cy="24" r="14" fill="white" />
          <path d="M38 40 H62 L58 50 Q66 64 70 78 H30 Q34 64 42 50 Z" fill="white" />
          <rect x="24" y="80" width="52" height="10" rx="4" fill="white" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
