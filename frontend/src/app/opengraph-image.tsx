import { ImageResponse } from "next/og";

export const alt = "FOOD CODE. Code it. Crave it.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture shown when a link to the site is shared. */
export default function ShareImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0d100c",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", fontSize: 170, fontWeight: 700 }}>
          FOOD <span style={{ color: "#8cc63f", marginLeft: 40 }}>CODE</span>
        </div>
        <div style={{ fontSize: 44, letterSpacing: 16 }}>CODE IT. CRAVE IT.</div>
        <div style={{ fontSize: 34, marginTop: 50, color: "#ffc53d" }}>Soups · Starters · Rice · Noodles</div>
      </div>
    ),
    size,
  );
}
