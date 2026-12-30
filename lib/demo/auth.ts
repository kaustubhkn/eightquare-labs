import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/lib/auth.config";
import { DEMO_USER_ID, DEMO_USERNAME, isDemoMode } from "@/lib/demo/mode";

/** Stands in for lib/auth.ts while DEMO_LOGIN=1. Its only account is the sample one. */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: isDemoMode
    ? [Credentials({ id: "demo", name: "Demo", credentials: {}, authorize: () => ({ id: DEMO_USER_ID, name: DEMO_USERNAME }) })]
    : [],
  session: { strategy: "jwt" },
  trustHost: true,
  callbacks: {
    jwt({ token, user }) {
      if (user) Object.assign(token, { userId: DEMO_USER_ID, username: DEMO_USERNAME, plan: "free" });
      return token;
    },
    session({ session, token }) {
      if (isDemoMode && session.user) Object.assign(session.user, { id: token.userId, plan: token.plan });
      return session;
    },
  },
});
