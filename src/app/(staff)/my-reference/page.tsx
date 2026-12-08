import { redirect } from "next/navigation";

/** Old address: Source · Document & Video is now one shared page at /reference. */
export default async function MyReferencePage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const topic = (await searchParams).topic;
  redirect(topic ? `/reference?topic=${encodeURIComponent(topic)}` : "/reference");
}
