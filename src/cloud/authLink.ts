export function parseSignInLink(
  input: string,
  projectUrl: string,
): { token_hash: string; type: "email" | "signup" | "magiclink" } {
  const link = new URL(input.trim());
  const project = new URL(projectUrl);
  if (link.origin !== project.origin || link.pathname !== "/auth/v1/verify")
    throw Error(
      "Use the original sign-in link from your Duit email. Long-press the email’s Sign in button and copy its link.",
    );
  const token_hash =
    link.searchParams.get("token") ?? link.searchParams.get("token_hash");
  const type = link.searchParams.get("type");
  if (!token_hash || !["email", "signup", "magiclink"].includes(type ?? ""))
    throw Error(
      "This is not a valid Duit sign-in link. Request a fresh email.",
    );
  return { token_hash, type: type as "email" | "signup" | "magiclink" };
}
