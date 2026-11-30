import { EventDashboard } from "@/components/EventDashboard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event · Basil & Brass RSVP Desk" };

export default async function EventPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  return <EventDashboard runId={runId} />;
}
