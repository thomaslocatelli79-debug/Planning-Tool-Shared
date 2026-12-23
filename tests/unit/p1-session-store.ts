import { AsyncLocalStorage } from "node:async_hooks";
import type { SessionUser } from "@/lib/auth/session";

export const sessionAls = new AsyncLocalStorage<SessionUser | null>();
