import Link from "next/link";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function Navbar() {
  const accessToken = cookies().get("zerocut_access")?.value;
  let profile: { role: "customer" | "provider"; full_name: string } | null = null;

  if (accessToken) {
    try {
      const supabase = createSupabaseServerClient();
      const { data: auth } = await supabase.auth.getUser(accessToken);
      if (auth.user) {
        const { data } = await supabase
          .from("profiles")
          .select("role, full_name")
          .eq("id", auth.user.id)
          .maybeSingle();
        profile = data;
      }
    } catch {
      profile = null;
    }
  }

  return (
    <header className="sticky top-0 z-50 border-b border-ink/[0.07] bg-cream/95 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-ink">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime text-lg">
              Z
            </span>
            <span>ZeroCut</span>
          </Link>
          <Link
            href="/prices"
            className="text-sm font-bold text-ink/70 hover:text-ink"
          >
            Price guide
          </Link>
        </div>

        {profile ? (
          <div className="flex items-center gap-2">
            <Link
              href={profile.role === "provider" ? "/provider" : "/customer"}
              className="hidden text-sm font-bold text-ink/70 sm:block"
            >
              {profile.full_name || (profile.role === "provider" ? "Provider" : "Customer")}
            </Link>
            <form action="/api/auth/logout" method="post">
              <button
                type="submit"
                className="rounded-full border border-ink/10 bg-white px-3 py-2 text-xs font-bold"
              >
                Log out
              </button>
            </form>
          </div>
        ) : (
          <Link
            href="/login"
            className="rounded-full bg-ink px-4 py-2 text-xs font-bold text-white"
          >
            Login
          </Link>
        )}
      </nav>
    </header>
  );
}
