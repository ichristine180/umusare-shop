"use server";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/lib/auth";
import { rwandaPhone } from "@/lib/format";

export async function login(d: FormData) {
  const phone = rwandaPhone(String(d.get("phone") ?? ""));
  if (!phone) return { error: "Enter a phone number like 078 123 4567." };
  const error = await signIn(phone, String(d.get("password") ?? "").slice(0, 200));
  if (error) return { error };
  redirect("/dashboard");
}
export async function logout() {
  await signOut();
  redirect("/login");
}
