import { z } from "zod";

export const desktopConnectionSchema = z.object({
  id: z.string().min(1),
  streamUrl: z.url(),
  token: z.string().min(1),
});
export type DesktopConnection = z.infer<typeof desktopConnectionSchema>;
export const desktopRequestSchema = z.object({
  token: z.string().min(1).optional(),
  intent: z.enum(["desktop", "task"]).default("desktop"),
});

export async function responseError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  const error = z.object({ error: z.string() }).safeParse(body);
  return new Error(error.success ? error.data.error : fallback);
}
