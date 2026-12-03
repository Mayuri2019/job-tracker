"use client";
import { useRouter } from "next/navigation";
import { ApplicationForm } from "@/components/application-form";
import { PageHeader } from "@/components/ui";

export default function NewApplication() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="New application" sub="Capture everything about the role in one place" />
      <div className="card p-5">
        <ApplicationForm onSaved={(a) => router.push(`/applications/${a.id}`)} onCancel={() => router.back()} />
      </div>
    </div>
  );
}
