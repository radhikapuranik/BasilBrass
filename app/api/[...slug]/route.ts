import { fail, options } from "@/lib/server";

export const dynamic = "force-dynamic";
export const OPTIONS = options;
const notFound = async () => fail(404, "Unknown API route. See /api-docs.");
export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const DELETE = notFound;
export const PATCH = notFound;
