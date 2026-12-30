import AdminPage from "../admin-page";
import { accounts } from "@/lib/admin-panel";
import UsersTable from "./users-table";

export const metadata = { title: "Użytkownicy" };
export const dynamic = "force-dynamic";
export default function UsersPage() {
  return <AdminPage current="/admin/users" title={<>Użytkownicy <span>MAX-a</span></>} render={async () => <UsersTable rows={await accounts()} />} />;
}
