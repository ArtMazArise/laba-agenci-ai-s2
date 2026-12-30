import PageHeader from "../page-header";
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
    <PageHeader current="/profile">Co o Tobie <span>pamiętam</span></PageHeader>
    {problem ? <p role="alert" className="questions-error">{problem}</p> : <ProfileForm initial={profile} />}
  </main>;
}
