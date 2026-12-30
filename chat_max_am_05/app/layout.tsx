import type { Metadata } from "next";
import "./globals.css";
import AppearanceSettings from "./appearance-settings";

export const metadata: Metadata = {
  title: "MAX od AM",
  description: "Mój pierwszy chatbot na kursie LABA",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pl" data-theme="skeleton" data-theme-preference="auto" data-layout="auto" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: `(function(){var t='auto',l='auto';try{var savedTheme=localStorage.getItem('max-theme'),savedLayout=localStorage.getItem('max-layout');if(['auto','skeleton','halloween','gothic','christmas','newyear'].includes(savedTheme))t=savedTheme;if(['auto','mobile','desktop'].includes(savedLayout))l=savedLayout}catch(e){}document.documentElement.dataset.themePreference=t;document.documentElement.dataset.theme=t==='auto'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'skeleton':'gothic'):t;document.documentElement.dataset.layout=l})()` }} /></head><body><AppearanceSettings />{children}</body></html>;
}
