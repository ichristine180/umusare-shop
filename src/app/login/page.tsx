import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { currentOwner } from "@/lib/auth";
import { login } from "./actions";

export const metadata = { title: "Log in", manifest: "/dashboard.webmanifest" };

export default async function Login() {
  if (await currentOwner()) redirect("/dashboard");
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <img src="/icon-192.png" alt="" className="size-16" />
      <h1 className="mt-5">Log in to your shop</h1>
      <ActionForm action={login} className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="phone">Phone number</label>
          <input id="phone" name="phone" type="tel" autoComplete="username" required className="field" placeholder="078 123 4567" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="field" />
        </div>
        <Submit busy="Logging in…">Log in</Submit>
      </ActionForm>
      <p className="mt-6 text-sm text-soft">No account, or forgot your password? Contact the person who set up your shop.</p>
    </main>
  );
}
