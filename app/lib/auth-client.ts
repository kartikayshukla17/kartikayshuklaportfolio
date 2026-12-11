import { createAuthClient } from "better-auth/react";
import { emailOTPClient, inferAdditionalFields } from "better-auth/client/plugins";
import type { Auth } from "./auth.server";

export const authClient = createAuthClient({
  plugins: [emailOTPClient(), inferAdditionalFields<Auth>()],
});
