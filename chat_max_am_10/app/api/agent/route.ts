import { guardedChat } from "@/lib/chat-guard";
import { POST as answer } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 90; // Zadanie ma 60 s; reszta to filtr, zapis i licznik.
export const POST = guardedChat("rozmowa", answer);
