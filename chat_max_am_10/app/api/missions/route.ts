import { guarded, jsonError } from "@/lib/guard";
import { POST as run } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 120;
export const POST = guarded({ endpoint: "misja", refuse: jsonError, handle: run });
