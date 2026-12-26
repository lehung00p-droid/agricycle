import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { dictionary, localeOf } from "./index";
export const i18n = cache(async()=>dictionary(localeOf((await cookies()).get("agri-locale")?.value)));
