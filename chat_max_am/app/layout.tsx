import type { Metadata, Viewport } from "next";
import "./globals.css";
import { product, siteUrl } from "@/lib/product";
import AppearanceSettings from "./appearance-settings";

const title = `${product.name}: ${product.slogan.join(" ")}`;
export const metadata: Metadata = {
  metadataBase: siteUrl() ? new URL(siteUrl()) : undefined,
  title: { default: title, template: `%s | ${product.name}` }, description: product.description, applicationName: product.name,
  openGraph: { title, description: product.description, siteName: product.name, locale: "pl_PL", type: "website" },
  twitter: { card: "summary_large_image", title, description: product.description },
};
export const viewport: Viewport = { themeColor: "#0b0e11" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pl" data-theme="skeleton" data-theme-preference="auto" data-layout="auto" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: `(function(){var t='auto',l='auto';try{var savedTheme=localStorage.getItem('max-theme'),savedLayout=localStorage.getItem('max-layout');if(['auto','skeleton','halloween','gothic','christmas','newyear'].includes(savedTheme))t=savedTheme;if(['auto','mobile','desktop'].includes(savedLayout))l=savedLayout}catch(e){}document.documentElement.dataset.themePreference=t;document.documentElement.dataset.theme=t==='auto'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'skeleton':'gothic'):t;document.documentElement.dataset.layout=l})()` }} /></head><body><AppearanceSettings />{children}</body></html>;
}
