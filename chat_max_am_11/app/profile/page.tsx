import PageHeader from "../page-header";
import { isMemoryEnabled, loadProfile } from "@/lib/memory";
import { emptyProfile } from "@/lib/profile";
import { requirePageUser } from "@/lib/page-session";
import ProfileForm from "./profile-form";

export const metadata = { title: "Profil" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requirePageUser();
  let profile = emptyProfile(), problem = isMemoryEnabled() ? "" : "Baza nie jest skonfigurowana: brakuje zmiennych Supabase.";
  if (!problem) try { profile = await loadProfile(user); } catch { problem = "Nie udało się odczytać profilu. Spróbuj odświeżyć stronę."; }
  return <main className="arena memory-page">
    <PageHeader user={user} current="/profile">Co o Tobie <span>pamiętam</span></PageHeader>
    {problem ? <p role="alert" className="questions-error">{problem}</p> : <ProfileForm initial={profile} />}
  </main>;
}
