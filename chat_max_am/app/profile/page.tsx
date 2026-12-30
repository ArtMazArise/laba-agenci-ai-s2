import { isMemoryEnabled, loadProfile } from "@/lib/memory";
import { emptyProfile } from "@/lib/profile";
import { requirePageSession } from "@/lib/page-session";
import ProfileForm from "./profile-form";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  await requirePageSession();
  let profile = emptyProfile(), problem = isMemoryEnabled() ? "" : "Baza nie jest skonfigurowana: brakuje SUPABASE_URL lub SUPABASE_SECRET_KEY.";
  if (!problem) try { profile = await loadProfile(); } catch { problem = "Nie udało się odczytać profilu. Spróbuj odświeżyć stronę."; }
  return <main className="arena memory-page">
    <header><h1>Co o Tobie <span>pamiętam</span></h1><nav className="memory-links"><a href="/">← Czat</a><a href="/?nowa=1">Nowa rozmowa</a><a href="/history">Historia</a></nav></header>
    {problem ? <p role="alert" className="questions-error">{problem}</p> : <ProfileForm initial={profile} />}
  </main>;
}
