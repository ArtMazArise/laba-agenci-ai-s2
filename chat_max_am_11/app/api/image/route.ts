import { guarded, maxText } from "@/lib/guard";
import { POST as draw } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 60;
export const POST = guarded({ endpoint: "obraz", refuse: maxText, handle: draw });
