
"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function PendingPage() {
  const router = useRouter();
  const supabase = createClient();

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f4f7f2] p-5">
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-xl">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-3xl">
          ⏳
        </div>

        <h1 className="text-2xl font-bold text-[#172b45]">
          Approval Pending
        </h1>

        <p className="mt-4 text-gray-600">
          Your FeatherLite account has been created successfully.
          An Admin must approve your account before you can access
          the inventory workspace.
        </p>

        <p className="mt-3 text-sm text-gray-500">
          Please contact your company Admin for approval.
        </p>

        <button
          onClick={handleLogout}
          className="mt-8 rounded-lg bg-[#172b45] px-6 py-3 font-semibold text-white hover:bg-[#243d5d]"
        >
          Sign Out
        </button>
      </div>
    </main>
  );
}
