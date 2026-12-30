import type { Metadata } from "next";
import { siteUrl } from "@/lib/product";
import Reel from "./reel";

export const metadata: Metadata = { title: "Rolka", robots: { index: false } };
export default function ReelPage() { return <Reel address={siteUrl().replace(/^https?:\/\//, "")} />; }
