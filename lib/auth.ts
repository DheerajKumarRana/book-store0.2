import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import bcrypt from "bcryptjs";
import dbConnect from "@/lib/db";
import User from "@/models/User";

export const authOptions: NextAuthOptions = {
    providers: [

        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                try {
                    console.log("[NextAuth] Authorize called for:", credentials?.email);
                    if (!process.env.NEXTAUTH_SECRET) {
                        console.warn("[NextAuth] WARNING: NEXTAUTH_SECRET is MISSING in env!");
                    }

                    await dbConnect();

                    const user = await User.findOne({ email: credentials?.email });

                    if (!user) {
                        console.log("[NextAuth] User not found");
                        throw new Error("No user found with this email");
                    }

                    if (user.isBlocked) {
                        console.log("[NextAuth] User blocked:", user.email);
                        throw new Error("Your account has been suspended.");
                    }

                    if (!user.password) {
                        console.log("[NextAuth] User has no password (social login?)");
                        throw new Error("Please login with your social account");
                    }

                    const isValid = await bcrypt.compare(
                        credentials?.password || "",
                        user.password
                    );

                    if (!isValid) {
                        console.log("[NextAuth] Invalid password");
                        throw new Error("Invalid password");
                    }

                    console.log("[NextAuth] Login successful for:", user.email);
                    return { id: user._id.toString(), name: user.name, email: user.email, role: user.role };
                } catch (error: any) {
                    console.error("[NextAuth] Authorize Error:", error);
                    throw new Error(error.message || "Internal Server Error");
                }
            },
        }),
    ],
    callbacks: {
        async signIn({ user, account }: any) {
            await dbConnect();
            // Check generic blocked status for any provider
            const existingUser = await User.findOne({ email: user.email });
            if (existingUser && existingUser.isBlocked) {
                console.log("[NextAuth] Blocked user attempted login:", user.email);
                return false; // Access Denied
            }


            return true;
        },
        async jwt({ token, user, account }: any) {
            if (account && user) {
                // On first sign in, user object is available

                token.role = user.role;
                token.id = user.id;
            }
            return token;
        },
        async session({ session, token }: any) {
            if (token && session.user) {
                (session.user as any).role = token.role;
                (session.user as any).id = token.id;
            }
            return session;
        },
    },
    pages: {
        signIn: "/login",
    },
    session: {
        strategy: "jwt" as const,
    },
    // Fallback to avoid "ikm" error in dev if env var is missing
    secret: process.env.NEXTAUTH_SECRET || "temporary_dev_secret_do_not_use_in_prod",
};
