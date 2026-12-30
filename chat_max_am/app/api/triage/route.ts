import { guarded, jsonError } from "@/lib/guard";
import { POST as sort } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 120;
export const POST = guarded({ endpoint: "triage", refuse: jsonError, handle: sort });
