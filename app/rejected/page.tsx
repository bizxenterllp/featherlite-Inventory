
"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function RejectedPage() {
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
        <h1 className="text-2xl font-bold text-red-700">
          Account Not Approved
        </h1>
        <p className="mt-4 text-gray-600">
          Your account access has not been approved.
          Please contact your company Admin.
        </p>
        <button
          onClick={handleLogout}
          className="mt-8 rounded-lg bg-[#172b45] px-6 py-3 font-semibold text-white"
        >
          Sign Out
        </button>
      </div>
    </main>
  );
}
