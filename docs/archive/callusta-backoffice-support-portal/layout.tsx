import { requireRole } from "@/lib/auth/require-role";
import { signOut } from "@/lib/auth/sign-out";

export default async function SupportLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("support_agent", "admin");

  return (
    <div>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "14px 24px",
          borderBottom: "1px solid #e5e7eb",
        }}
      >
        <strong style={{ color: "#1E293B" }}>Call Usta · Support</strong>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 13, color: "#6b7280" }}>
          <span>{profile.full_name ?? profile.email}</span>
          <form action={signOut}>
            <button type="submit" style={{ background: "none", border: "none", color: "#6b7280", textDecoration: "underline", cursor: "pointer", font: "inherit" }}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main style={{ padding: 24 }}>{children}</main>
    </div>
  );
}
