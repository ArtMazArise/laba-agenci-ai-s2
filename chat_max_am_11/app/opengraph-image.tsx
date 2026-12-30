import { ImageResponse } from "next/og";
import { product } from "@/lib/product";

export const alt = `${product.name}: ${product.slogan.join(" ")}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, color: "#f0f3f5", background: "#0b0e11", backgroundImage: "radial-gradient(circle at 90% 10%, #344a1c, #0b0e11 55%)" }}>
    <div style={{ display: "flex", fontSize: 40, color: "#bef264" }}>{product.name}</div>
    <div style={{ display: "flex", flexDirection: "column", fontSize: 98, lineHeight: 1.05, letterSpacing: -4 }}><div>{product.slogan[0]}</div><div style={{ color: "#bef264" }}>{product.slogan[1]}</div></div>
    <div style={{ display: "flex", fontSize: 30, color: "#b0b9c2" }}>Szkice odpowiedzi dla małych firm</div>
  </div>, size);
}
